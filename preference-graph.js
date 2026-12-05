// Events are the persisted graph. Derived edges retain multiplicity, including opposing votes.
export const pairKey=(a,b)=>JSON.stringify(a<b?[a,b]:[b,a]);
export function preferenceGraph(ids,events){
  const edges=new Map(ids.map(id=>[id,new Map()])), pairs=new Map();
  for(const [index,event] of events.entries()){
    const [a,b]=event.pair,key=pairKey(a,b);
    const record=pairs.get(key)||{pair:[a,b],events:[]};
    record.events.push(event);record.last=index;pairs.set(key,record);
    if(event.choice==='same'||event.choice==='skip')continue;
    const from=event.choice==='left'?a:b,to=from===a?b:a;
    const out=edges.get(from);out.set(to,(out.get(to)||0)+1);
  }
  // Tarjan components isolate contradictions before ordering the resulting DAG.
  const index=new Map(),low=new Map(),stack=[],open=new Set(),group=new Map(),groups=[];
  function visit(id){
    index.set(id,index.size);low.set(id,index.get(id));stack.push(id);open.add(id);
    for(const to of edges.get(id).keys()){
      if(!index.has(to)){visit(to);low.set(id,Math.min(low.get(id),low.get(to)));}
      else if(open.has(to))low.set(id,Math.min(low.get(id),index.get(to)));
    }
    if(low.get(id)!==index.get(id))return;
    const members=[];let item;
    do{item=stack.pop();open.delete(item);group.set(item,groups.length);members.push(item);}while(item!==id);
    groups.push(members);
  }
  ids.forEach(id=>{if(!index.has(id))visit(id);});
  const links=groups.map(()=>new Set()),degree=groups.map(()=>0),balance=new Map(ids.map(id=>[id,0]));
  for(const [id,out] of edges)for(const [to,n] of out){
    const a=group.get(id),b=group.get(to);
    if(a===b){balance.set(id,balance.get(id)+n);balance.set(to,balance.get(to)-n);}
    else if(!links[a].has(b)){links[a].add(b);degree[b]++;}
  }
  function reaches(from,to){
    const a=group.get(from),b=group.get(to),pending=[a],visited=new Set(pending);
    while(pending.length){const id=pending.pop();if(id===b)return true;
      for(const next of links[id])if(!visited.has(next)){visited.add(next);pending.push(next);}
    }return false;
  }
  return {edges,pairs,group,groups,links,degree,balance,reaches};
}
export function constrainedOrder(ids,graph,score){
  const {groups,degree,links,balance}=graph,remaining=[...degree],original=new Map(ids.map((id,i)=>[id,i]));
  const sorted=groups.map(m=>[...m].sort((a,b)=>balance.get(b)-balance.get(a)||score.get(b)-score.get(a)||original.get(a)-original.get(b)));
  const ready=groups.map((_,i)=>i).filter(i=>!remaining[i]),order=[];
  while(ready.length){
    ready.sort((a,b)=>score.get(sorted[b][0])-score.get(sorted[a][0])||original.get(sorted[a][0])-original.get(sorted[b][0]));
    const id=ready.shift();order.push(...sorted[id]);
    for(const to of links[id])if(!--remaining[to])ready.push(to);
  }
  return order;
}
export function refinement(s,model,ready){
  const {graph,order}=model,candidates=new Map();
  function offer(a,b,priority){
    const key=pairKey(a,b),record=graph.pairs.get(key);
    // Cool down repeated or just-deferred prompts. A listener may always revisit manually.
    if(record&&s.events.length-record.last<=Math.min(4,s.ids.length-1))return;
    const value=priority-(record?.events.length||0)*2;
    if(!candidates.has(key)||value>candidates.get(key).value)candidates.set(key,{pair:[a,b],value});
  }
  const pos=new Map(order.map((id,i)=>[id,i]));
  for(const e of model.disagreements||[]){
    const [a,b]=e.pair,mid=Math.floor((pos.get(a)+pos.get(b))/2);
    for(const id of [a,b])for(const i of [pos.get(id)-1,pos.get(id)+1,mid]){
      const other=order[i];
      if(other&&other!==a&&other!==b&&!graph.pairs.has(pairKey(id,other)))offer(id,other,26+Math.min(model.count.get(other),5)*.2);
    }
  }
  for(const rec of graph.pairs.values()){
    const [a,b]=rec.pair,last=rec.events.at(-1);
    if(graph.group.get(a)===graph.group.get(b))offer(a,b,30);
    else if(last.choice==='same')offer(a,b,20);
    else if(last.choice==='skip')offer(a,b,2);
  }
  for(let i=0;i<order.length;i++)for(let j=i+1;j<Math.min(order.length,i+5);j++){
    const a=order[i],b=order[j];
    if(!graph.reaches(a,b))offer(a,b,10-(j-i)+Math.min(2,graph.edges.get(b).size*.2));
  }
  const best=[...candidates.values()].sort((a,b)=>b.value-a.value)[0];
  if(!best)return {slot:null,pair:null,path:'Refinement'};
  return ready.find(g=>g.pair.every(id=>best.pair.includes(id)))||{slot:null,pair:best.pair,path:'Refinement'};
}
