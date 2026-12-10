import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {sourceRows,aggregate} from '../statistics-model.js';
import {derive,datasets} from '../statistics-datasets.js';
import {makeModule,preset,layouts,validDashboard} from '../dashboard-layout.js';
import {geometry} from '../statistics-charts.js';
import {enrichRecord,missingFields,enrichmentFields} from '../statistics-enrichment.js';
import {cleanExtras} from '../portability.js';
const context={};runInNewContext(readFileSync(new URL('../assets/vendor/d3-hierarchy.min.js',import.meta.url),'utf8'),context);globalThis.d3=context.d3;
const ids=['a','b','c'];
const state={albums:Object.fromEntries(ids.map((id,i)=>[id,{id,title:id,artist:id,year:'2001',genres:[['rock','pop'],['pop'],[]][i]}])),library:ids,orders:{c:ids}};
const data=aggregate(sourceRows(state,'c')),ctx={data,base:data,ranked:true};
const chart=makeModule('genres');let model=derive(chart,ctx);
assert.equal(model.denominator,3);assert.equal(model.items[0].value,2);
chart.weight='fractional';model=derive(chart,ctx);assert.equal(model.denominator,2);assert.equal(model.items[0].value,1.5);
chart.limit='1';assert.deepEqual(derive(chart,ctx).items[1].rows.map(r=>r.id),['a']);
chart.chart='bars';model=derive(chart,ctx);assert.equal(model.denominator,3);
for(const type of ['treemap','bubbles']){
  const shapes=geometry(type,[{value:3},{value:1}]);const area=s=>type==='treemap'?s.width*s.height:s.r*s.r;
  assert.ok(Math.abs(area(shapes[0])/area(shapes[1])-3)<1e-8);
  if(type==='bubbles')assert.ok(Math.hypot(shapes[0].cx-shapes[1].cx,shapes[0].cy-shapes[1].cy)>=shapes[0].r+shapes[1].r);
}
for(const layout of Object.keys(layouts)){
  const v={version:1,layout,pages:{[layout]:preset(layout,data,true)}};assert.ok(validDashboard(v));assert.deepEqual(cleanExtras({dashboard:v}).dashboard,v);
}
assert.ok(!validDashboard({version:2}));assert.equal(datasets.month[1].includes('paired'),false);
const controller=new AbortController(),signal=controller.signal;
const album={id:'manual:stable',title:'Test',artist:'Credit',year:'2001',musicBrainzGroupId:'g',musicBrainzReleaseId:'e'};
const api={catalogDetails:async kind=>kind==='group-details'?{'first-release-date':'2001-04-02',genres:[{name:'Ambient',count:1}],tags:[{name:'ambient'}]}:{'release-group':{id:'g'},country:'JP',date:'2008-02'},resolveAlbum:async()=>({id:'e',source:'exact',confidence:'high',tracks:[{duration:60000},{duration:120000}]})};
const result=await enrichRecord(album,Object.keys(enrichmentFields),null,signal,api);assert.deepEqual(result.unresolved,[]);assert.equal(result.patch.releaseDate,'2001-04-02');assert.equal(result.patch.editionReleaseDate,'2008-02');assert.equal(result.patch.runtimeMs,180000);assert.deepEqual(result.patch.genres,['Ambient']);assert.equal(album.id,'manual:stable');
const miss=await enrichRecord(album,['genres'],null,signal,{...api,catalogDetails:async()=>({})});assert.deepEqual(missingFields({...album,...miss.patch},['genres']),[]);assert.deepEqual(missingFields({...album,...miss.patch},['genres'],true),['genres']);
const fail=await enrichRecord(album,['genres'],null,signal,{catalogDetails:async()=>{throw Error('503');}});assert.ok(fail.failure);assert.deepEqual(missingFields({...album,...fail.patch},['genres']),['genres']);
controller.abort();await assert.rejects(enrichRecord(album,['genres'],null,signal,api));
console.log('Dashboard, area, metadata, cancellation and preference fixtures passed.');
