// Frozen v3 graph regressions protect completed historical results. Current placement is tested in displacement.mjs.
import assert from 'node:assert/strict';
import {bracket,evidence} from '../bracket.js';
for(const n of [4,8,16,32,100,256,500]){
  const ids=Array.from({length:n},(_,i)=>'A'+(i+1));
  const s={version:3,ids,seeding:ids,events:[]};
  while(!bracket(s).final){
    const game=bracket(s).games.find(g=>g.pair.every(Boolean)&&!g.event);
    const [a,b]=game.pair.map(id=>Number(id.slice(1)));
    s.events.push({pair:game.pair,slot:game.slot,choice:a>b?'left':'right'});
  }
  const start=performance.now(),model=evidence(s),positions=new Map(model.order.map((id,i)=>[id,i]));
  const violations=s.events.filter(e=>{const [a,b]=e.pair.map(id=>positions.get(id));return (a<b)!==(e.choice==='left');}).length;
  console.log(n,violations,'violations',Math.round(performance.now()-start)+'ms',n===4?model.order:'');
  if(!process.env.DIAGNOSTIC)assert.equal(violations,0);
}

const sample=(ids,choices)=>({version:3,ids,seeding:ids,events:choices.map(([a,b,choice='left'])=>({pair:[a,b],choice}))});
const chain=sample(['D','C','B','A'],[['A','B'],['B','C'],['C','D']]);
assert.deepEqual(evidence(chain).order,['A','B','C','D']);
assert.equal(evidence(chain).graph.reaches('A','D'),true);
const conflict=sample(['C','B','D','A'],[['A','B'],['B','C'],['C','A'],['A','B'],['B','D']]);
let model=evidence(conflict);
assert.equal(model.graph.groups.filter(g=>g.length===3).length,1);
assert.equal(model.graph.edges.get('A').get('B'),2);
assert.equal(model.order.at(-1),'D');
assert.deepEqual(evidence(JSON.parse(JSON.stringify(conflict))).order,model.order);
const baseline=evidence(chain).order;chain.events.push({pair:['A','C'],choice:'right'});
assert(evidence(chain).graph.groups.some(g=>g.length>1));chain.events.pop();assert.deepEqual(evidence(chain).order,baseline);
const isolated=sample(['C','B','X','A','Y'],[['A','B'],['B','X'],['B','Y'],['B','Y'],['B','Y']]);
assert(evidence(isolated).order.indexOf('A')<evidence(isolated).order.indexOf('B'));
const neutral=sample(['B','A','C'],[['A','B','same'],['B','C','skip']]);
assert.deepEqual(evidence(neutral).order,neutral.ids);assert.equal(evidence(neutral).graph.edges.get('A').size,0);
const finalists=sample(['A','B'],[]);finalists.events.push({slot:'Primary path-1-0',pair:['A','B'],choice:'left'},{slot:'Final reflection-1-1',pair:['A','B'],choice:'left'});
for(let n=0;n<5;n++)finalists.events.push({pair:['B','A'],choice:'left'});
assert.equal(evidence(finalists).final[0],'A');assert.equal(evidence(finalists).order[0],'B');

const {refinement}=await import('../preference-graph.js');
let complete=evidence(sample(['A','B','C'],[['A','B'],['B','C']]));
assert.equal(refinement(sample(['A','B','C'],[['A','B'],['B','C']]),complete,[]).pair,null);
const unrelated=sample(['X','A','B','C','Y'],[['C','A']]);
assert.deepEqual(evidence(unrelated).order.filter(id=>['X','B','Y'].includes(id)),['X','B','Y']);
const historical={...finalists,version:2,status:'accepted',baseline:finalists.ids};
const {proposed}=await import('../reflection-engine.js');
assert.equal(proposed(historical)[0],'A');
assert.equal(proposed({...historical,status:'active'})[0],'B');
