// Fixtures refer to earlier fixture outputs. null means a bye, undefined means pending.
export function seedBracket(s,albums){
  const ids=[...s.ids];
  if(s.method==='Random'){
    let seed=Math.floor(s.seed*100000);
    for(let i=ids.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
  }else if(s.method==='Musical similarity'){
    ids.sort((a,b)=>String(albums[a].genres?.[0]||'').localeCompare(String(albums[b].genres?.[0]||''))||albums[a].artist.localeCompare(albums[b].artist));
  }else if(s.method==='Adaptive'){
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
  function fixture(path,stage,a,b){
    const slot=path+'-'+stage+'-'+games.length, pair=[a,b],event=results.get(slot);
    const game={slot,path,stage,pair,event,deferred:deferred.has(slot)};
    games.push(game);
    if(a===undefined||b===undefined)return [undefined,undefined];
    if(a===null||b===null){game.bye=true;return [a??b,null];}
    if(!event)return [undefined,undefined];
    const first=event.pair[event.choice==='left'?0:1];return [first,first===a?b:a];
  }
  function reduce(path,stage,entries){const yes=[],no=[];for(let i=0;i<entries.length;i+=2){const [a,b]=fixture(path,stage,entries[i],entries[i+1]);yes.push(a);no.push(b);}return [yes,no];}
  while(primary.length>1){
    round++;const [advance,rediscover]=reduce('Primary path',round,primary);primary=advance;
    if(round===1)secondary=rediscover;
    else secondary=secondary.map((id,i)=>fixture('Rediscovery path',2*round-2,id,rediscover[rediscover.length-1-i])[0]);
    if(primary.length>1)secondary=reduce('Rediscovery path',2*round-1,secondary)[0];
  }
  const [first,second]=fixture('Final reflection',1,primary[0],secondary[0]);
  let final=first?[first,second]:null;
  if(first&&first===secondary[0]){
    const [a,b]=fixture('Final reflection',2,primary[0],secondary[0]);final=a?[a,b]:null;
  }
  return {games,final};
}
export function evidence(s){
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
  for(const [i,id] of s.ids.entries()){
    const v=stats.get(id),n=count.get(id),strength=v.decisiveOpponents.reduce((a,b)=>a+raw.get(b),0)/(n||1);
    score.set(id,((.5-i/(s.ids.length-1))*6+ n*(raw.get(id)+.045*(v.stages[0]+v.stages[1])+strength*.1))/(6+n));
  }
  const order=[...s.ids].sort((a,b)=>score.get(b)-score.get(a));
  const tree=bracket(s);
  if(tree.final)order.splice(0,order.length,...tree.final,...order.filter(id=>!tree.final.includes(id)));
  return {stats,score,seen,count,order,...tree};
}
export function schedule(s){
  const model=evidence(s),ready=model.games.filter(g=>g.pair.every(Boolean)&&!g.event);
  const game=ready.find(g=>!g.deferred&&(s.depth!=='Quick'||g.path==='Primary path'))||ready.find(g=>!g.deferred);
  if(game)return game;
  // No forced replay of an unresolved fixture. Explore adjacent placement instead.
  const recent=new Map(s.events.map((e,i)=>[JSON.stringify([...e.pair].sort()),i]));
  let best,p=-Infinity;
  for(let i=1;i<model.order.length;i++){
    const pair=model.order.slice(i-1,i+1),value=-(recent.get(JSON.stringify([...pair].sort()))??-1)-Math.abs(model.score.get(pair[0])-model.score.get(pair[1]))*.01;
    if(value>p){p=value;best=pair;}
  }
  return {pair:best,path:'Placement stage',slot:null};
}
