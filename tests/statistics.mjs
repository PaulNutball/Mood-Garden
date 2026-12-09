import assert from 'node:assert/strict';
import {sourceRows,rangeRows,aggregate,representation,compare,reflectionStats} from '../statistics-model.js';
function data(n){
  const ids=Array.from({length:n},(_,i)=>'a'+i);
  return {library:ids,orders:{c:ids},albums:Object.fromEntries(ids.map((id,i)=>[id,{id,title:'Edition '+i,artist:i%2?'Guest & Band':'Band',year:'2000',releaseDate:i%2?'1999-10':'2000',genres:i%2?[' AMBIENT ','ambient','Jazz']:[],trackCount:i%2?10:null}]))};
}
const d=data(4);delete d.albums.a2.year;delete d.albums.a2.releaseDate;d.albums.a2.artist='';
const cache=new Map([['a0',[{duration:2000},{duration:3000}]],['a2',[{duration:0}]]]);
const rows=sourceRows(d,'c',cache),a=aggregate(rows),b=aggregate(rangeRows(rows,2,2));
assert.equal(a.rows.length,4);assert.equal(a.groups.artist.size,2);assert.equal(a.groups.genres.get('ambient').rows.length,2);
assert.equal(a.known.artist,3);assert.equal(a.known.year,3);assert.equal(a.groups.decade.get(1990).rows.length,2);
assert.equal(a.groups.month.get('October').rows.length,2);assert.equal(a.groups.pairs.size,1);
assert.equal(a.groups.pairs.values().next().value.rows.length,2);assert.equal(a.known.month,2);
assert.equal(a.tracks,23);assert.equal(a.duration,5000);assert.equal(a.known.duration,1);
assert.equal(b.rows[0].rank,2);assert.equal(b.rows[0].score,2/3);
const g=representation(a,b,'genres')[0];assert.equal(g.ratio,2);assert.equal(g.difference,0.5);
assert.equal(sourceRows(d,null)[0].score,null);assert.equal(sourceRows(data(1),'c')[0].score,1);
const c=compare(rows,[...rows].reverse());assert.equal(c.rho,-1);assert.equal(c.jaccard,1);
assert.equal(compare(rows,rows).rho,1);assert.equal(compare([],[]).jaccard,null);
const disjoint=compare(rows.slice(0,2),rows.slice(2));assert.equal(disjoint.rho,null);assert.equal(disjoint.jaccard,0);
const overlap=compare(rows.slice(0,3),rows.slice(1));assert.equal(overlap.jaccard,.5);assert.equal(overlap.shared.length,2);assert.equal(overlap.onlyA.length,1);
const s={id:'s',baseline:['a0','a1'],lastApplied:['a1','a0'],events:['left','same','skip'].map(choice=>({pair:['a0','a1'],choice}))};
const history=reflectionStats([s,s],new Set(d.library));assert.equal(history.counts.left,1);assert.equal(history.counts.skip,1);assert.equal(history.albums.get('a0').preferred,1);assert.equal(history.albums.get('a1').decisive,1);assert.equal(history.moves.length,2);assert.equal(history.pairings.values().next().value,3);
assert.equal(reflectionStats([s],new Set(['a1'])).albums.size,0);
for(const n of [0,10,100,500]){
  const state=data(n),times=[];
  for(let i=0;i<21;i++){const start=performance.now();const r=sourceRows(state,'c');aggregate(r);compare(r,r);times.push(performance.now()-start);}
  console.log(n+' albums, median normalize + aggregate + self-compare: '+times.sort((a,b)=>a-b)[10].toFixed(2)+' ms');
}
