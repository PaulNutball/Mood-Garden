import {evidence,schedule} from './bracket.js';
// Replay only expressed preferences. Equal resonance and skips affect scheduling alone.
export function estimate(s){
  if(s.version>=2)return evidence(s,s.version===2&&s.status!=='active');
  if(s.status==='active')return evidence({...s,seeding:s.ids});
  const score=new Map(s.ids.map(id=>[id,0])), seen=new Map(), count=new Map(s.ids.map(id=>[id,0]));
  for(const h of s.events){
    const [a,b]=h.pair;
    seen.set(key(a,b),h);
    if(h.choice!=='left'&&h.choice!=='right')continue;
    const delta=(Number(h.choice==='left')-1/(1+Math.exp(score.get(b)-score.get(a))))*.8;
    score.set(a,score.get(a)+delta);score.set(b,score.get(b)-delta);
    count.set(a,count.get(a)+1);count.set(b,count.get(b)+1);
  }
  return {order:[...s.ids].sort((a,b)=>score.get(b)-score.get(a)),score,seen,count};
}
const key=(a,b)=>JSON.stringify([a,b].sort());
export function nextPair(s,albums){
  if(s.version>=2)return schedule(s).pair;
  const {order,score,seen,count}=estimate(s),n=order.length;
  let best=-Infinity,pair;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const a=order[i],b=order[j], h=seen.get(key(a,b));
    const jitter=Math.abs(Math.sin((i+1)*19+(j+1)*31+s.seed+s.events.length))*0.15;
    let priority=jitter-(count.get(a)+count.get(b))*.8-Math.abs(score.get(a)-score.get(b));
    if(!s.events.length && s.method==='Random')priority=jitter;
    else if(s.method==='Existing ranking')priority-=Math.log(j-i);
    else if(s.method==='Musical similarity' && (albums[a].artist===albums[b].artist||albums[a].genres?.some(g=>albums[b].genres?.includes(g))))priority+=1;
    if(h)priority-=1000+(h===s.events.at(-1)?1000:0);
    if(priority>best){best=priority;pair=[a,b];}
  }
  return pair;
}
export function proposed(s){
  const order=s.refined||estimate(s).order, included=new Set(order);let i=0;
  return s.baseline.map(id=>included.has(id)?order[i++]:id);
}
