import {fitPlacement} from './placement.js';
import {preferenceGraph,constrainedOrder,refinement} from './preference-graph.js';
// Fixtures refer to earlier fixture outputs. null means a bye, undefined means pending.
export function seedBracket(s,albums){
  const ids=[...s.ids];
  if(s.method==='Random'){
    let seed=Math.floor(s.seed*100000);
    for(let i=ids.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
  }else if(s.method==='Nearby Rankings'||s.method==='Mixed'){
    let seed=Math.floor(s.seed*100000);
    function random(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);}
    for(let start=0;start<ids.length;start+=6){
      for(let i=Math.min(start+5,ids.length-1);i>start;i--){const j=start+random(i-start+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
    }
    if(s.method==='Mixed')for(let i=1;i<ids.length;i+=6){const j=random(ids.length);[ids[i],ids[j]]=[ids[j],ids[i]];}
  }else if(s.method==='Musical similarity'){
    ids.sort((a,b)=>String(albums[a].genres?.[0]||'').localeCompare(String(albums[b].genres?.[0]||''))||albums[a].artist.localeCompare(albums[b].artist));
  }else if(s.method==='Adaptive'||s.method==='Current Ranking'){
    const half=Math.ceil(ids.length/2),tail=ids.splice(half).reverse();
    return ids.flatMap((id,i)=>tail[i]?[id,tail[i]]:[id]);
  }
  return ids;
}
export function bracket(s){
  const results=new Map(),deferred=new Map();
  s.events.forEach((e,i)=>{if(e.slot){if(['left','right'].includes(e.choice))results.set(e.slot,e);else deferred.set(e.slot,i);}});
  const games=[],size=2**Math.ceil(Math.log2(s.seeding.length));
  let primary=[...s.seeding],secondary=[],round=0;
  // Spread empty slots over first-round pairs.
  for(let i=0;i<size-s.seeding.length;i++)primary.splice(2*i+1,0,null);
  function fixture(path,stage,left,right){
    const input=value=>value&&typeof value==='object'?value.id:value;
    const a=input(left),b=input(right);
    const slot=path+'-'+stage+'-'+games.length, pair=[a,b],event=results.get(slot);
    const game={slot,path,stage,pair,parents:[left?.slot,right?.slot],event,deferred:deferred.has(slot)};
    games.push(game);
    const outputs=(x,y)=>[{id:x,slot},{id:y,slot}];
    if(a===undefined||b===undefined)return outputs(undefined,undefined);
    if(a===null||b===null){game.bye=true;return outputs(a??b,null);}
    if(!event)return outputs(undefined,undefined);
    const first=event.pair[event.choice==='left'?0:1];return outputs(first,first===a?b:a);
  }
  function reduce(path,stage,entries){const yes=[],no=[];for(let i=0;i<entries.length;i+=2){const [a,b]=fixture(path,stage,entries[i],entries[i+1]);yes.push(a);no.push(b);}return [yes,no];}
  while(primary.length>1){
    round++;const [advance,rediscover]=reduce('Primary path',round,primary);primary=advance;
    if(round===1)secondary=rediscover;
    else secondary=secondary.map((id,i)=>fixture('Rediscovery path',2*round-2,id,rediscover[rediscover.length-1-i])[0]);
    if(primary.length>1)secondary=reduce('Rediscovery path',2*round-1,secondary)[0];
  }
  const [first,second]=fixture('Final reflection',1,primary[0],secondary[0]);
  let final=first.id?[first.id,second.id]:null;
  if(first.id&&first.id===secondary[0].id){
    const [a,b]=fixture('Final reflection',2,second,first);final=a.id?[a.id,b.id]:null;
  }
  return {games,final};
}
export function evidence(s, historical=false, placement=null){
  const stats=new Map(s.ids.map(id=>[id,{p:[0,0],r:[0,0],x:[0,0],stages:[0,0],opponents:[],decisiveOpponents:[],same:0,skip:0}]));
  const seen=new Map(),count=new Map(),score=new Map(),raw=new Map();
  for(const e of s.events){
    const [a,b]=e.pair;seen.set(JSON.stringify([a,b].sort()),e);
    const path=e.slot?.startsWith('Primary')?'p':e.slot?.startsWith('Rediscovery')?'r':'x';
    for(const [i,id] of e.pair.entries()){
      const stat=stats.get(id);stat.opponents.push(e.pair[1-i]);
      if(e.choice==='same'||e.choice==='skip'){stat[e.choice]++;continue;}
      stat.decisiveOpponents.push(e.pair[1-i]);
      stat[path][Number((e.choice==='left')!==(i===0))]++;
      if(path!=='x'){const j=Number(path==='r');stat.stages[j]=Math.max(stat.stages[j],Number(e.slot.split('-')[1]));}
    }
  }
  const ratio=([a,b])=>(a-b)/(a+b+4);
  for(const [id,v] of stats){raw.set(id,1.4*ratio(v.p)+ratio(v.r)+ratio(v.x));count.set(id,[...v.p,...v.r,...v.x].reduce((a,b)=>a+b,0));}
  const tree=bracket(s);
  if(!historical){
    const graph=preferenceGraph(s.ids,s.events);
    if(s.version>=4 || s.status==='active'){
      const model=placement||fitPlacement(s),pos=new Map(model.order.map((id,i)=>[id,i]));
      const disagreements=s.events.filter(e=>['left','right'].includes(e.choice)&&(pos.get(e.pair[0])<pos.get(e.pair[1]))!==(e.choice==='left'));
      return {stats,seen,count,graph,...model,disagreements,...tree};
    }
    for(const id of s.ids){
      const n=count.get(id),v=stats.get(id),strength=v.decisiveOpponents.reduce((sum,to)=>sum+raw.get(to),0)/(n||1);
      // A lone decision supplies a hard edge; no numerical bonus is needed.
      score.set(id,Math.max(0,n-1)/(n+4)*(raw.get(id)+.045*(v.stages[0]+v.stages[1])+strength*.1));
    }
    return {stats,score,seen,count,order:constrainedOrder(s.ids,graph,score),graph,...tree};
  }
  for(const [i,id] of s.ids.entries()){
    const v=stats.get(id),n=count.get(id),strength=v.decisiveOpponents.reduce((a,b)=>a+raw.get(b),0)/(n||1);
    score.set(id,((.5-i/(s.ids.length-1))*6+ n*(raw.get(id)+.045*(v.stages[0]+v.stages[1])+strength*.1))/(6+n));
  }
  const order=[...s.ids].sort((a,b)=>score.get(b)-score.get(a));
  if(tree.final)order.splice(0,order.length,...tree.final,...order.filter(id=>!tree.final.includes(id)));
  return {stats,score,seen,count,order,...tree};
}
export function schedule(s){
  const ready=bracket(s).games.filter(g=>g.pair.every(Boolean)&&!g.event);
  return ready.find(g=>!g.deferred)||refinement(s,evidence(s),ready);
}
