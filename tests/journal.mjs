import assert from 'node:assert/strict';
import {journalPlan} from '../store.js';
const record=(id,length)=>({key:'mood-garden.pending-reflection.'+id,raw:JSON.stringify({id,session:'s',length,pair:['a','b'],choice:'right',slot:'slot'})});
const broken={key:'broken',raw:'{'};
const plan=journalPlan([record('second',1),broken,record('first',0)]);
assert.deepEqual(plan.ready.map(r=>r.entry.id),['first','second']);assert.deepEqual(plan.issues,[broken]);
assert.equal(journalPlan([record('one',1),record('two',1)]).blocked.get('s'),1);
