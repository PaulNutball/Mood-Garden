import {evidence} from './bracket.js';
let cached;
export function modelFor(s,reuseStrengths=false){
  const key=s.id+':'+(s.calculationId||s.events.length);
  if(cached?.key!==key){
    const old=reuseStrengths&&cached?.session===s.id?cached.model:null;
    const placement=old?{score:old.score,order:old.order,prior:old.prior,precision:old.precision}:null;
    cached={key,session:s.id,model:evidence(s,false,placement)};
  }
  return cached.model;
}
export function forgetModel(){cached=null;}
export function slotOrder(s){
  const subset=s.refined||modelFor(s).order, included=new Set(subset);let i=0;
  return s.baseline.map(id=>included.has(id)?subset[i++]:id);
}
export function matchesSaved(d,s){const expected=s.lastApplied||s.baseline,actual=d.orders[s.cid];return actual?.length===expected.length&&actual.every((id,i)=>id===expected[i]);}
export function applyOrder(d,s,order){
  if(!matchesSaved(d,s))throw Error('The collection changed. Start a fresh Reflection to use its latest ranking.');
  const old=d.orders[s.cid],points=d.spatial[s.cid],ys=old.map(id=>points[id].y);
  order.forEach((id,i)=>{if(old[i]!==id)points[id].y=ys[i];});d.orders[s.cid]=[...order];s.lastApplied=[...order];
}
export function applyDecision(d,entry){
  const s=d.reflections?.find(x=>x.id===entry.session&&x.status==='active');
  if(!s||s.completed||s.settled||!entry.slot||s.lastDecision===entry.id)return false;
  if(!matchesSaved(d,s)||s.events.length!==entry.length||s.pair.some((id,i)=>id!==entry.pair[i])||s.slot!==entry.slot)return false;
  if(entry.slot){const g=modelFor(s).games.find(g=>g.slot===entry.slot);if(!g||g.event||!g.pair.every(id=>entry.pair.includes(id)))return false;}
  delete s.recommendedSlot;
  const previousKey=s.id+':'+(s.calculationId||s.events.length);
  s.events.push({pair:entry.pair,choice:entry.choice,...(entry.note?{note:entry.note}:{}),slot:entry.slot});
  s.calculationId=entry.id;
  const decisive=entry.choice==='left'||entry.choice==='right';
  if(decisive){delete s.adjustments;delete s.refined;}
  const model=modelFor(s,!decisive&&cached?.key===previousKey);
  if(decisive)applyOrder(d,s,slotOrder(s));
  advanceFixture(s,model);s.lastDecision=entry.id;
  return true;
}

export function advanceFixture(s,model=modelFor(s)){
  const next=model.games.find(g=>!g.event&&!g.deferred&&g.pair.every(Boolean));
  s.completed=Boolean(model.final);
  s.settled=!next;
  s.slot=next?.slot??null;
  if(next)s.pair=[...next.pair];
}
