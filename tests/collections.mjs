import assert from 'node:assert/strict';
import {createCollection,duplicateCollection,exportSnapshot,portableFile,importCollection,addSelection,rankedFile,filename,rankedAlbums} from '../collections.js';
import {playlistCSV,releaseTracks} from '../playlist.js';
import {validateArchive} from '../store.js';

const timings=[];
for(const n of [0,1,20,97,100,256,500]){
  const d={version:3,user:{id:'u'},collections:[],albums:{},library:[],orders:{},spatial:{},relationships:[],reflections:[]};
  for(let i=0;i<n;i++){const id='a'+i;d.library.push(id);d.albums[id]={id,title:i?'音楽 "B", C':'=SUM(1,2)',artist:'A & B',year:'2026',releaseDate:'2026-05'};}
  const src=createCollection(d,'音楽 2026',d.library);if(n)d.spatial[src].a0.size=121;
  const t={n};function measure(key,fn){const a=performance.now();const value=fn();t[key]=+(performance.now()-a).toFixed(2);return value;}
  const copy=measure('duplicate',()=>duplicateCollection(d,src));assert.deepEqual(d.spatial[copy],d.spatial[src]);assert.deepEqual(d.orders[src],d.orders[copy]);assert.notEqual(src,copy);
  if(n){d.spatial[copy].a0.x+=123;assert.notEqual(d.spatial[copy].a0.x,d.spatial[src].a0.x);}
  duplicateCollection(d,src);assert.equal(d.collections.at(-1).name,'音楽 2026 (Copy 2)');
  const selection=new Set(d.library.filter((_,i)=>i%2===0).reverse()),ids=rankedAlbums(d,src,selection).map(r=>r.id);
  const sub=measure('create',()=>createCollection(d,'Subset',ids));assert.deepEqual(d.orders[sub],ids);assert.throws(()=>createCollection(d,' Subset ',[]));
  const dest=createCollection(d,'Destination',ids.slice(0,1));
  if(n){const result=measure('append',()=>addSelection(d,src,dest,selection));assert.equal(result.skipped,1);assert.deepEqual(d.orders[dest],ids);assert.equal(addSelection(d,src,dest,selection).added.length,0);}
  const snap=exportSnapshot(d,src),csv=measure('albumCSV',()=>rankedFile(snap,'album',false));
  if(n)assert(csv.includes('"\'=SUM(1,2)"'));if(n>2)assert(csv.includes('"音楽 ""B"", C"'));
  const file=measure('jsonExport',()=>JSON.parse(rankedFile(snap,'json',true)));assert(!('user' in file));assert(!('reflections' in file));assert.deepEqual(file.order,d.orders[src]);
  const incoming=measure('jsonImport',()=>importCollection(d,file));assert.deepEqual(d.spatial[incoming],d.spatial[src]);assert.notEqual(incoming,src);
  if(n){const f=structuredClone(file);f.spatial.a0.x=NaN;assert.throws(()=>importCollection(d,f));delete f.spatial.a0;assert.throws(()=>importCollection(d,f));}
  const ss=exportSnapshot(d,src,selection);assert.deepEqual(portableFile(ss).order,ids);assert(filename(ss,'playlist',true,true).includes('-partial'));
  if(n>4)assert(rankedFile(ss,'text',true).indexOf('5. ')<rankedFile(ss,'text',true).indexOf('3. '));
  const tracks=releaseTracks({title:'Album',media:[2,1].map(i=>({position:i,'track-count':1,tracks:[{position:1,title:'Disc '+i,'artist-credit':[{name:'Guest'}],recording:{isrcs:['USABC1200001']}}]}))});
  assert.equal(tracks[0].title,'Disc 1');assert.equal(tracks[0].artist,'Guest');
  const packed=measure('playlistCSV',()=>playlistCSV(snap.rows.map(()=>tracks)));assert.equal(packed.split('\r\n').length,2*n+2);timings.push(t);
}
console.table(timings);

const blank=()=>({version:3,user:{id:'u'},collections:[],albums:{},library:[],orders:{},spatial:{},relationships:[]});
const d=blank(),a={id:'new',title:'Line, one\n"two"',artist:'Ártist',aliases:['provider:42']};
d.albums.new=a;const cid=createCollection(d,'A',['new']);
const f=portableFile(exportSnapshot(d,cid)),target=blank();
target.albums.local={...a,id:'local',title:'My correction'};target.library=['local'];
const imported=importCollection(target,f);assert.deepEqual(target.orders[imported],['local']);assert.equal(target.albums.local.title,'My correction');validateArchive(target);
const empty=blank();const fresh=importCollection(empty,f);assert.deepEqual(empty.orders[fresh],['new']);assert.deepEqual(empty.library,['new']);validateArchive(empty);
for(const mutate of [f=>f.schema++,f=>f.order.push('new'),f=>f.order[0]='missing',f=>f.albums.new.image='javascript:test',f=>f.spatial.new.size=0]){
  const bad=structuredClone(f),before=structuredClone(target);mutate(bad);assert.throws(()=>importCollection(target,bad));assert.deepEqual(target,before);
}
assert.throws(()=>releaseTracks({media:[{position:1,'track-count':3,tracks:[]}]}));
