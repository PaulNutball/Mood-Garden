import {months,representation} from './statistics-model.js';

const pieces=['donut','pie','columns','bars','treemap','bubbles','table'];
export const chartNames={donut:'Donut',pie:'Pie',columns:'Vertical columns',bars:'Horizontal bars',treemap:'Treemap',bubbles:'Packed bubbles',heatmap:'Heatmap',overlap:'Collection overlap',paired:'Paired comparison',artwork:'Artwork grid',table:'Table',diversity:'Artist diversity',number:'Number'};
export const datasets={
  artist:['Artist representation',['bubbles',...pieces.filter(k=>k!=='bubbles'),'artwork']],
  artistScore:['Artist ranking performance',['bars','columns','table']],
  diversity:['Artist diversity',['diversity','number','table']],
  genres:['Genre representation',['donut',...pieces.filter(k=>k!=='donut'),'artwork']],
  preference:['Ranking preferences',['paired','table']],
  pairs:['Genre relationships',['heatmap','table']],
  year:['Release years',['columns',...pieces.filter(k=>k!=='columns')]],
  decade:['Release decades',pieces],month:['Release months',['columns','heatmap','donut','pie','table']],
  country:['Release countries',pieces],overlap:['Collection overlap',['overlap','donut','pie','table']],
  agreement:['Ranking agreement',['number','table']],
  decisions:['Reflection decisions',pieces],frequency:['Comparison frequency',['bars','bubbles','table']],
  movement:['Reflection ranking movement',['table','bars']],
  coverage:['Metadata coverage',['heatmap','bars','table']],
  tracks:['Track counts',['columns','bars','table']],duration:['Album runtime',['bars','columns','table']],
  ranked:['Highest-ranked albums',['artwork','table']]
};
export const fieldNames={artist:'Artist credits',genres:'Genres',year:'Release year',month:'Release month',country:'Release country',tracks:'Track count',duration:'Runtime'};
const partTypes=new Set(['donut','pie','treemap','bubbles']);
const unique=rows=>[...new Map(rows.map(r=>[r.id,r])).values()];
const entry=(label,value,rows,extra={})=>({label:String(label),value,rows,...extra});
const fmt=(k,v)=>k==='pairs'?JSON.parse(v).join(' × '):k==='decade'?v+'s':String(v);
export function derive(module,ctx){
  const {dataset:k,chart}=module,{data,base}=ctx,{rows,groups,known}=data;
  let items=[],denominator=rows.length,caption='',unit='albums',partition=false,chronological=false;
  if(groups[k]){
    const proportional=k==='genres'&&partTypes.has(chart);
    const weighted=proportional&&module.weight==='fractional';
    items=[...groups[k].values()].map(g=>entry(fmt(k,g.value),weighted?g.rows.reduce((n,r)=>n+1/r.genres.length,0):g.rows.length,g.rows,{order:k==='month'?months.indexOf(g.value):g.value,axes:k==='pairs'?JSON.parse(g.value):undefined}));
    partition=k!=='pairs'&&(k!=='genres'||proportional);
    chronological=['month','year','decade'].includes(k);
    if(proportional){unit=weighted?'fractional albums':'genre assignments';denominator=items.reduce((n,i)=>n+i.value,0);}
    else if(partTypes.has(chart))denominator=known[k];
    caption=known[k]+' of '+rows.length+' albums with '+(fieldNames[k]||datasets[k][0]).toLowerCase()+'.';
    if(proportional)caption+=' Shares of '+unit+' across tagged albums.';
    if(k==='genres'&&!proportional)caption+=' Albums can have multiple tags.';
    if(['year','decade'].includes(k)&&items.length===1&&known[k]===rows.length)caption='All '+rows.length+' albums fall in '+items[0].label+'.';
  }else if(k==='diversity'){
    items=[...groups.artist.values()].map(g=>entry(g.value,g.rows.length,g.rows));denominator=known.artist;
    caption=items.length===known.artist&&known.artist?'A different artist credit on every credited album.':'Collaborations use the stored artist credit.';
  }else if(k==='artistScore'&&ctx.ranked){
    const best=module.metric==='best';unit=best?'highest rank':'normalized score';denominator=null;
    items=[...groups.artist.values()].map(g=>entry(g.value,best?g.rows[0].rank:g.mean,g.rows,{detail:g.rows.length+' albums · #'+g.rows[0].rank+' '+g.rows[0].album.title}));
    caption=best?'Lower ranks are better.':'First place scores 1, last place scores 0. Original collection ranks.';
  }else if(k==='preference'&&ctx.ranked){
    const key=['artist','genres','year','decade'].includes(module.dimension)?module.dimension:'genres',subset=ctx.subset;
    items=representation(base,subset,key).map(g=>entry(fmt(key,g.value),g.part??0,g.b,{secondary:g.full,detail:g.a.length+' full · '+g.b.length+' in range'}));
    denominator=1;unit='share';caption='Full collection ('+base.rows.length+') / ranked range ('+subset.rows.length+').';
  }else if(['overlap','agreement'].includes(k)&&ctx.other&&ctx.ranked){
    const c=ctx.comparison;
    if(k==='overlap'){
      items=[entry('First only',c.onlyA.length,c.onlyA),entry('Shared',c.shared.length,c.shared),entry('Second only',c.onlyB.length,c.onlyB)];
      denominator=c.union;partition=true;caption=ctx.names.join(' / ')+'. '+c.shared.length+' shared albums.';
    }else{
      denominator=null;unit='Spearman ρ';if(c.rho!=null)items=[entry('Relative rank agreement',c.rho,c.shared,{detail:c.shared.length+' shared albums'})];
      caption=ctx.names.join(' / ')+'. Requires two shared albums.';
    }
  }else if(k==='coverage'){
    items=Object.entries(fieldNames).map(([key,label])=>entry(label,known[key],rows.filter(r=>Array.isArray(r[key])?r[key].length:r[key]!=null)));
    caption='Albums with known metadata out of '+rows.length+'.';
  }else if(k==='ranked'&&ctx.ranked){
    items=rows.map(r=>entry(r.album.title,r.rank,[r],{detail:r.album.artist+' · #'+r.rank}));unit='rank';denominator=null;
  }else if(k==='duration'||k==='tracks'){
    const isTime=k==='duration';unit=isTime?'minutes':'tracks';denominator=null;
    items=rows.filter(r=>r[k]!=null).map(r=>entry(r.album.title,isTime?r[k]/60000:r[k],[r]));
    caption=known[k]+' of '+rows.length+' albums have '+(isTime?'a complete runtime.':'a known track count.');
  }else if(['decisions','frequency','movement'].includes(k)){
    const {sessions,stats,byId}=ctx.reflection;
    if(k==='frequency'){
      items=[...stats.albums].map(([id,a])=>entry(byId.get(id).album.title,a.seen,[byId.get(id)]));unit='appearances';
    }else if(k==='movement'){
      items=stats.moves.map(m=>entry(byId.get(m.id).album.title,Math.abs(m.from-m.to),[byId.get(m.id)],{detail:'#'+m.from+' → #'+m.to}));unit='positions';
    }else{
      const choices={left:'Left preferred',right:'Right preferred',same:'Same-Same but Different',skip:'Skipped'};
      for(const [choice,label] of Object.entries(choices)){
        const ids=new Set();
        for(const s of sessions)for(const e of s.events||[])if(e.choice===choice&&e.pair.every(id=>byId.has(id)))e.pair.forEach(id=>ids.add(id));
        items.push(entry(label,stats.counts[choice],[...ids].map(id=>byId.get(id))));
      }
      unit='decisions';partition=true;
    }
    denominator=items.reduce((n,i)=>n+i.value,0);caption=ctx.historyCaption;
    if(!denominator)items=[];
  }
  if(!ctx.ranked&&['ranked','preference','artistScore','agreement','overlap'].includes(k))caption='Choose a ranked collection in the chart or workspace source.';
  else if(!ctx.other&&['overlap','agreement'].includes(k))caption='Choose two collections to compare.';
  if(!rows.length&&!['overlap','agreement'].includes(k))items=[];
  const sort=module.sort||'default';
  if(sort==='name')items.sort((a,b)=>a.label.localeCompare(b.label));
  else if(sort==='default'&&chronological)items.sort((a,b)=>a.order-b.order);
  else if(sort==='default'&&k==='overlap'){/* Keep the two unique regions on either side of the intersection. */}
  else items.sort((a,b)=>(sort==='ascending'||(sort==='default'&&(k==='ranked'||(k==='artistScore'&&module.metric==='best')))?a.value-b.value:b.value-a.value)||a.label.localeCompare(b.label));
  const limit=Number(module.limit)||Infinity;
  if(items.length>limit&&chart!=='overlap'){
    const rest=items.slice(limit);items=items.slice(0,limit);
    if(partition&&partTypes.has(chart))items.push(entry('Other',rest.reduce((n,i)=>n+i.value,0),unique(rest.flatMap(i=>i.rows))));
    else caption+=' Showing '+items.length+' of '+(items.length+rest.length)+'.';
  }
  return {items,caption,denominator,unit,total:rows.length,artistCount:groups.artist.size,credited:known.artist};
}
