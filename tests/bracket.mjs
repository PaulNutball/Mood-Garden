import assert from 'node:assert/strict';
import {schedule,seedBracket,evidence,bracket} from '../bracket.js';
function session(n){
  const ids=Array.from({length:n},(_,i)=>'album'+i),s={ids,events:[],method:'Existing ranking',depth:'Deep',seed:12};
  s.seeding=seedBracket(s,{});return s;
}
function record(s,choice){
  const {slot,pair}=schedule(s);
  s.events.push({slot,pair,choice});return slot;
}
for(const n of [2,3,5,16,31,256]){
  for(const reset of [false,true]){
    const s=session(n);
    while(!bracket(s).final){
      assert(s.events.length<2*n);
      const g=schedule(s);assert(g.slot);
      record(s,g.path==='Final reflection'&&reset?'right':'left');
    }
    assert.equal(s.events.length,2*n-2+Number(reset));
    const model=evidence(s);assert.deepEqual(model.order.slice(0,2),model.final);
    assert.equal([...model.count.values()].reduce((a,b)=>a+b),s.events.length*2);
    assert.equal(new Set(model.order).size,n);
    for(const [id,v] of model.stats)if(!model.final.includes(id))assert.equal(v.p[1]+v.r[1],2);
  }
}
const deferred=session(8),start=schedule(deferred);
for(let i=0;i<12;i++)record(deferred,i%2?'same':'skip');
assert.deepEqual(evidence(deferred).order,deferred.ids);
assert.equal(schedule(deferred).slot,null);
assert.equal(evidence(deferred).count.get(start.pair[0]),0);
const s=session(100),initial=schedule(s);record(s,'right');
assert(Math.abs(evidence(s).order.indexOf(initial.pair[1])-s.ids.indexOf(initial.pair[1]))<10);
s.events.pop();assert.deepEqual(schedule(s),initial);
const accumulated=session(16);
while(!bracket(accumulated).final){
  const game=schedule(accumulated);
  record(accumulated,game.path==='Final reflection'?'right':'left');
}
const result=evidence(accumulated);
const one=[...result.stats].find(([,v])=>v.p[0]+v.r[0]===1)[0];
const strong=[...result.stats].find(([id,v])=>!result.final.includes(id)&&v.p[0]+v.r[0]>=3)[0];
assert(result.order.indexOf(strong)<result.order.indexOf(one));
console.log('Bracket progression, reset, byes, unresolved choices, undo and evidence stability passed.');
