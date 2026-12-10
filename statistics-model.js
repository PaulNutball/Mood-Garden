import {albumMetadata,rankedAlbums} from './collections.js';

export const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const clean=value=>typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
export const fraction=(count,total)=>total?count/total:null;
export const rankScore=(rank,size)=>rank==null?null:size===1?1:(size-rank)/(size-1);

export function sourceRows(state,cid,cache=new Map()){
  const rows=cid==null?state.library.map(id=>({album:state.albums[id],id,rank:null})):rankedAlbums(state,cid);
  return rows.map(row=>{
    const a=row.album,meta=albumMetadata(a),listing=cache.get(a.id);
    const genres=[...new Set(meta.genres.map(clean).filter(Boolean).map(g=>g.toLowerCase()))].sort();
    // Preserve the stored release date's precision and source semantics.
    const date=String(meta.date),parts=/^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.exec(date);
    const year=parts?Number(parts[1]):null;
    const tracks=listing?.length?listing.length:Number.isInteger(a.trackCount)&&a.trackCount>0?a.trackCount:null;
    const duration=Number.isFinite(a.runtimeMs)&&a.runtimeMs>0?a.runtimeMs:listing?.length&&listing.every(t=>Number.isFinite(t.duration)&&t.duration>0)?listing.reduce((n,t)=>n+t.duration,0):null;
    const pairs=[];
    for(let i=0;i<genres.length;i++)for(let j=i+1;j<genres.length;j++)pairs.push(JSON.stringify([genres[i],genres[j]]));
    const artist=clean(a.artist);
    return {...row,artist:artist&&artist.toLowerCase()!=='unknown artist'?artist:null,genres,pairs,year,decade:year?Math.floor(year/10)*10:null,
      month:parts?.[2]?months[Number(parts[2])-1]:null,tracks,duration,country:a.releaseCountry||listing?.[0]?.releaseCountry||null,score:rankScore(row.rank,rows.length)};
  });
}
export function rangeRows(rows,min,max){return rows.filter(r=>r.rank==null||(r.rank>=min&&r.rank<=max));}
export const dimensions=['artist','genres','pairs','year','decade','month','country'];
export function aggregate(rows){
  const groups=Object.fromEntries(dimensions.map(k=>[k,new Map()]));
  const known=Object.fromEntries([...dimensions,'tracks','duration'].map(k=>[k,0]));
  let tracks=0,duration=0;
  for(const row of rows){
    for(const key of dimensions){
      const values=Array.isArray(row[key])?row[key]:row[key]==null?[]:[row[key]];
      if(values.length)known[key]++;
      for(const value of values){
        const map=groups[key];if(!map.has(value))map.set(value,{value,rows:[],sum:0,mean:null});
        const g=map.get(value);g.rows.push(row);if(row.score!==null){g.sum+=row.score;g.mean=g.sum/g.rows.length;}
      }
    }
    if(row.tracks!=null){tracks+=row.tracks;known.tracks++;}
    if(row.duration!=null){duration+=row.duration;known.duration++;}
  }
  return {rows,groups,known,tracks,duration};
}
export function representation(base,subset,key){
  return [...new Set([...base.groups[key].keys(),...subset.groups[key].keys()])].map(value=>{
    const a=base.groups[key].get(value)?.rows||[],b=subset.groups[key].get(value)?.rows||[];
    const full=fraction(a.length,base.rows.length),part=fraction(b.length,subset.rows.length);
    return {value,a,b,full,part,difference:full==null||part==null?null:part-full,ratio:full&&part!=null?part/full:null};
  }).sort((x,y)=>(y.part||0)-(x.part||0)||y.a.length-x.a.length);
}
export function compare(a,b){
  const left=new Map(a.map(r=>[r.id,r])),right=new Map(b.map(r=>[r.id,r]));
  const shared=a.filter(r=>right.has(r.id)),onlyA=a.filter(r=>!right.has(r.id)),onlyB=b.filter(r=>!left.has(r.id));
  const union=a.length+onlyB.length,n=shared.length;
  const positions=new Map(b.filter(r=>left.has(r.id)).map((r,i)=>[r.id,i]));
  const squares=shared.reduce((sum,r,i)=>sum+(i-positions.get(r.id))**2,0);
  const differences=shared.map(row=>({row,other:right.get(row.id),difference:row.score-right.get(row.id).score})).sort((x,y)=>Math.abs(y.difference)-Math.abs(x.difference));
  return {shared,onlyA,onlyB,union,inA:fraction(n,a.length),inB:fraction(n,b.length),jaccard:fraction(n,union),rho:n<2?null:1-6*squares/(n*(n*n-1)),differences};
}
export function reflectionStats(sessions,allowed){
  const counts={left:0,right:0,same:0,skip:0},albums=new Map(),pairings=new Map(),moves=[];
  for(const s of new Map(sessions.map(s=>[s.id,s])).values()){
    for(const e of s.events||[]){
      if(!Object.hasOwn(counts,e.choice)||!e.pair.every(id=>allowed.has(id)))continue;
      counts[e.choice]++;
      const key=JSON.stringify([...e.pair].sort());pairings.set(key,(pairings.get(key)||0)+1);
      e.pair.forEach((id,i)=>{
        const a=albums.get(id)||{seen:0,preferred:0,decisive:0};a.seen++;
        if(['left','right'].includes(e.choice)){a.decisive++;if((e.choice==='left')===(i===0))a.preferred++;}
        albums.set(id,a);
      });
    }
    if(s.baseline&&s.lastApplied){
      const before=new Map(s.baseline.map((id,i)=>[id,i+1]));
      s.lastApplied.forEach((id,i)=>{if(allowed.has(id)&&before.has(id)&&before.get(id)!==i+1)moves.push({id,from:before.get(id),to:i+1,session:s.id});});
    }
  }
  return {counts,albums,pairings,moves:moves.sort((a,b)=>Math.abs(b.from-b.to)-Math.abs(a.from-a.to))};
}
