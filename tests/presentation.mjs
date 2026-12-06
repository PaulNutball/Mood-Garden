import assert from 'node:assert/strict';
import {bracket} from '../bracket.js';
import {applyDecision,modelFor} from '../live-reflection.js';
for(const count of [2,5,8,17,97]){
  const ids=Array.from({length:count},(_,i)=>'album'+i),s={status:'active',version:4,id:'manual'+count,cid:'c',ids,baseline:ids,seeding:ids,events:[]};
  const d={reflections:[s],orders:{c:[...ids]},spatial:{c:Object.fromEntries(ids.map((id,i)=>[id,{x:i,y:i,size:10}]))}};
  while(!bracket(s).final){
    const model=modelFor(s),available=model.games.filter(g=>g.pair.every(Boolean)&&!g.event);
    const chosen=available.at(-1);s.pair=chosen.pair;s.slot=chosen.slot;
    const entry={id:crypto.randomUUID(),session:s.id,length:s.events.length,slot:s.slot,pair:s.pair,choice:'right',note:''};
    assert(applyDecision(d,entry));assert(!applyDecision(d,entry));
    for(const g of model.games)for(const source of g.parents.filter(Boolean))assert(model.games.findIndex(p=>p.slot===source)<model.games.indexOf(g));
  }
  const model=bracket(s),reset=model.games.at(-1);assert.equal(reset.stage,2);assert.deepEqual(reset.parents,[model.games.at(-2).slot,model.games.at(-2).slot]);
  assert.equal(s.events.length,2*count-1);
}
console.log('Out-of-order fixture selection, duplicate prevention, actual dependency links, byes and final resets passed.');
