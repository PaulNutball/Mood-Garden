import assert from 'node:assert/strict';
import {applyDecision,advanceFixture,modelFor,slotOrder} from '../live-reflection.js';
import {cleanOverlaps,seedPositions} from '../universe-layout.js';

for(const n of [2,3,4,8,25,97,122,256,500]){
  const ids=Array.from({length:n},(_,i)=>'a'+i),baseline=['outside',...ids];
  const s={id:'finish'+n,cid:'c',status:'active',version:4,ids,seeding:ids,baseline,events:[]};
  const d={reflections:[s],orders:{c:[...baseline]},spatial:{c:seedPositions('c',baseline)}};
  advanceFixture(s);
  function record(choice){
    const e={id:crypto.randomUUID(),session:s.id,slot:s.slot,length:s.events.length,pair:s.pair,choice};
    assert(applyDecision(d,e));assert(!applyDecision(d,e));
  }
  while(!s.settled)record(s.events.length%2?'same':'skip');
  assert(!s.completed);assert.equal(s.slot,null);assert.deepEqual(d.orders.c,baseline);
  while(!s.completed){
    const m=modelFor(s),eligible=m.games.filter(g=>!g.event&&g.pair.every(Boolean));
    assert(eligible.length);const g=eligible.at(-1);s.pair=g.pair;s.slot=g.slot;s.settled=false;
    record(n%2===0?'right':'left');
  }
  assert(modelFor(s).final);assert(s.settled);assert.equal(s.slot,null);
  assert.equal(s.events.filter(e=>['left','right'].includes(e.choice)).length,2*n-2+Number(n%2===0));
  assert.deepEqual(d.orders.c,slotOrder(s));assert.equal(d.orders.c[0],'outside');
  const points=seedPositions('c',ids),old=structuredClone(points);
  if(n>=3){points[ids[1]].x=points[ids[0]].x;points[ids[1]].y=points[ids[0]].y;}
  const before=structuredClone(points),changes=cleanOverlaps(points,ids);
  if(n>=3)assert(changes.length);
  for(const id of ids){assert.equal(points[id].y,before[id].y);assert.equal(points[id].size,old[id].size);}
  assert.deepEqual(cleanOverlaps(points,ids),[]);for(const c of changes)points[c.id].x=c.before;assert.deepEqual(points,before);
}
console.log('Completion, blocked fixtures, both finals, subset ranks and repeatable cleanup passed at all nine sizes.');
