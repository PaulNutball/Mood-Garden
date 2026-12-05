import assert from 'node:assert/strict';
import {applyDecision,applyOrder,forgetModel,modelFor,slotOrder} from '../live-reflection.js';
import {seedBracket,schedule,bracket} from '../bracket.js';
import {fitPlacement} from '../placement.js';

const ids=Array.from({length:97},(_,i)=>'A'+(i+1)),cid='personal';
const d={orders:{[cid]:[...ids]},spatial:{[cid]:Object.fromEntries(ids.map((id,i)=>[id,{x:i+2,y:i*10,size:i+20}]))},reflections:[]};
function begin(method,seed){
  const ids=[...d.orders[cid]],s={version:4,engine:4,live:true,cid,ids,baseline:[...ids],id:crypto.randomUUID(),seed,method,events:[],status:'active'};
  s.seeding=seedBracket(s,{});const next=schedule(s);s.slot=next.slot;s.pair=next.pair;d.reflections.push(s);return s;
}
function event(s,choice){return {id:crypto.randomUUID(),session:s.id,length:s.events.length,pair:[...s.pair],slot:s.slot,choice,note:'local'};}
const s=begin('Mixed',0.12345),first=event(s,'right');
assert(applyDecision(d,first));assert(!applyDecision(d,first));assert.deepEqual(d.orders[cid],fitPlacement(s).order);
const cached=modelFor(s);assert.strictEqual(cached,modelFor(structuredClone(s)));
assert(applyDecision(d,event(s,'same')));assert.strictEqual(cached.score,modelFor(s).score);
const prior=s.events.pop();s.pair=prior.pair;s.slot=prior.slot;s.calculationId=crypto.randomUUID();applyOrder(d,s,slotOrder(s));assert.deepEqual(d.orders[cid],fitPlacement(s).order);
while(!bracket(s).final){
  const g=bracket(s).games.find(g=>!g.event&&g.pair.every(Boolean));s.slot=g.slot;s.pair=g.pair;
  assert(applyDecision(d,event(s,'right')));
}
assert.equal(new Set(s.events.flatMap(e=>e.pair)).size,97);
const last=[...d.orders[cid]];s.status='finished';const fresh=begin('Nearby Rankings',0.8);
assert.deepEqual(fresh.baseline,last);assert.equal(fresh.events.length,0);assert.notEqual(s.id,fresh.id);
assert(!applyDecision(d,event(s,'right')));
assert(applyDecision(d,event(fresh,'left')));applyOrder(d,fresh,fresh.baseline);fresh.status='restored';assert.deepEqual(d.orders[cid],last);
for(const [i,id] of ids.entries()){assert.equal(d.spatial[cid][id].x,i+2);assert.equal(d.spatial[cid][id].size,i+20);}
for(const method of ['Nearby Rankings','Mixed','Random']){
  const a=seedBracket({...s,method,seed:12},{}),b=seedBracket({...s,method,seed:13},{});
  assert.notDeepEqual(a,b);assert.equal(new Set(a).size,ids.length);
  if(method==='Nearby Rankings')assert(a.every((id,i)=>Math.abs(ids.indexOf(id)-i)<=5));
}
const conflict=begin('Random',16),pending=event(conflict,'right');d.orders[cid].reverse();assert(!applyDecision(d,pending));assert.equal(conflict.events.length,0);
forgetModel();console.log('97-album bracket, live persistence, idempotence, stale-session protection, seed diversity, baseline restore and cached placement passed.');
