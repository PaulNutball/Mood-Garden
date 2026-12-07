import assert from 'node:assert/strict';
import {matches,sortedLibrary} from '../library-browser.js';

const albums={
  a:{title:'Dawn',artist:'North',releaseDate:'2025-05-12',year:'2025',addedAt:'2026-02-01'},
  b:{title:'Arc',artist:'Vale',releaseDate:'2025-05',year:2025},
  c:{title:'Low',artist:'Vale',year:2025,addedAt:'2026-01-01'},
  d:{title:'Echo',artist:'North'},
  e:{title:'Ash',artist:'North',releaseDate:'2025-05-12',year:2025}
};
const ids=Object.freeze(['d','a','b','c','e']);
const sorted=(field,direction)=>sortedLibrary(ids,albums,field,direction);
assert.equal(sorted('default'),ids);
assert.deepEqual(sorted('releaseDate','asc'),['c','b','e','a','d']);
assert.deepEqual(sorted('releaseDate','desc'),['e','a','b','c','d']);
assert.deepEqual(sorted('year','desc'),['b','e','a','c','d']);
assert.deepEqual(sorted('addedAt','desc'),['a','c','b','e','d']);
assert.deepEqual(sorted('artist','asc'),['e','a','d','b','c']);
assert.deepEqual(sorted('title','desc'),['c','d','a','e','b']);
const matching=ids.filter(id=>matches(albums[id],{artist:'north',from:2025},false));
assert.deepEqual(sortedLibrary(matching,albums,'title','asc'),['e','a']);
console.log('Library sorting, partial dates, unknowns, tie breaks and combined filtering passed.');
