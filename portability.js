import {validDashboard} from './dashboard-layout.js';
import {validateArchive,upgrade,identityIndex,resolveAlbumId} from './store.js';

const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
const albumKeys=['id','title','artist','year','originalYear','musicBrainzReleaseId','trackCount','releaseType','releaseDate','image','aliases','genres','subgenres','genre','subgenre','addedAt','preview','releaseCountry','runtimeMs','releaseDateSource','originalReleaseDate','editionReleaseDate','musicBrainzGroupId','metadataSources','releaseTags','metadataMisses'];
export function makeBackup(state, cid, extras={}) {
  const collections=cid?state.collections.filter(c=>c.id===cid):state.collections;
  const reflections=(state.reflections||[]).filter(s=>!cid||s.cid===cid);
  const ids=cid?[...new Set([...state.orders[cid],...reflections.flatMap(s=>s.baseline)])]:Object.keys(state.albums);
  const orders={},spatial={};
  for(const c of collections){
    orders[c.id]=state.orders[c.id];
    spatial[c.id]=Object.fromEntries(orders[c.id].map(id=>[id,pick(state.spatial[c.id][id],['x','y','size','manual','tilt'])]));
  }
  const data={reflections,version:3,user:{id:state.user.id},active:cid||state.active,collections:collections.map(c=>pick(c,['name','year','id','sample','userId'])),orders,spatial,
    albums:Object.fromEntries(ids.map(id=>[id,pick(state.albums[id],albumKeys)])),
    library:cid?ids.filter(id=>!id.startsWith('sample:')):state.library,relationships:cid?[]:state.relationships};
  return {format:'mood-garden',schema:1,kind:cid?'collection':'archive',data,...(cid?{}:{extras})};
}
export function unpack(file){
  const wrapped=file?.format==='mood-garden';
  if(wrapped && (file.schema!==1 || !['archive','collection'].includes(file.kind)))throw Error('Unsupported backup format. Open it with a compatible version of Mood Garden.');
  const data=upgrade(wrapped?file.data:file);
  if(wrapped && file.kind==='collection' && data.collections.length!==1)throw Error('Invalid collection backup.');
  return {data,kind:wrapped?file.kind:'archive',extras:cleanExtras(wrapped?file.extras:{camera:data.camera})};
}
function garden(g){
  if(typeof g?.id!=='string'||typeof g.name!=='string'||!Array.isArray(g.albums)||!g.albums.every(v=>typeof v==='string'))throw Error('Invalid original cosmos record.');
  return pick(g,['id','name','albums']);
}
export function cleanExtras(raw={}){
  const c=raw.camera;
  if(c!=null && (![c.x,c.y,c.z].every(Number.isFinite)||c.z<=0||typeof c.cid!=='string'))throw Error('Invalid camera position.');
  return {...(validDashboard(raw.dashboard)?{dashboard:raw.dashboard}:{}),camera:c?pick(c,['x','y','z','cid']):null,cosmos:(raw.cosmos??[]).map(garden),garden:raw.garden?garden(raw.garden):null};
}
export function mergeArchive(current, incoming){
  const state=structuredClone(current);
  const albumIndex=identityIndex(current);
  const remap=new Map();
  for(const a of Object.values(incoming.albums)){
    const id=resolveAlbumId(current,a,albumIndex)||a.id;
    remap.set(a.id,id);
    if(!state.albums[id])state.albums[id]=a;
  }
  state.library=[...new Set([...state.library,...incoming.library.map(id=>remap.get(id))])];
  for(const c of incoming.collections){
    const clash=Object.hasOwn(state.orders,c.id),cid=clash?crypto.randomUUID():c.id;
    state.collections.push({...c,id:cid,userId:state.user.id,name:c.name+(clash?' (imported)':'')});
    state.orders[cid]=incoming.orders[c.id].map(id=>remap.get(id));
    state.spatial[cid]=Object.fromEntries(incoming.orders[c.id].map(id=>[remap.get(id),incoming.spatial[c.id][id]]));
    for(const source of incoming.reflections||[]){
      if(source.cid!==c.id)continue;
      const map=ids=>ids.map(id=>remap.get(id));
      const session={...source,id:crypto.randomUUID(),cid,baseline:map(source.baseline),ids:map(source.ids),pair:map(source.pair),events:source.events.map(e=>({...e,pair:map(e.pair)}))};
      if(source.lastApplied)session.lastApplied=map(source.lastApplied);
      if(source.cleanupUndo)session.cleanupUndo=source.cleanupUndo.map(change=>({...change,id:remap.get(change.id)}));
      if(source.seeding)session.seeding=map(source.seeding);
      if(source.adjustments)session.adjustments=source.adjustments.map(map);
      if(source.refined)session.refined=map(source.refined);
      (state.reflections??=[]).push(session);
    }
    if(c.id===incoming.active)state.active=cid;
  }
  const existing=new Set(state.relationships.map(r=>JSON.stringify(r)));
  for(const r of incoming.relationships)if(!existing.has(JSON.stringify(r)))state.relationships.push(r);
  return validateArchive(state);
}
