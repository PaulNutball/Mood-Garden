import {appendLibrary,validateArchive} from './store.js';
import {seedPositions} from './universe-layout.js';

const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(value,k)).map(k=>[k,structuredClone(value[k])]));
const albumFields=['id','title','artist','year','musicBrainzReleaseId','releaseDate','originalYear','image','aliases','genre','genres','subgenre','subgenres','releaseCountry','runtimeMs','trackCount','releaseType','releaseDateSource','originalReleaseDate','editionReleaseDate','musicBrainzGroupId','metadataSources','releaseTags'];
const layoutFields=['x','y','size','tilt','manual'];
const fold=name=>name.normalize('NFC').trim().toLowerCase();
function identifiers(album){return [album.id,...album.aliases||[],...(album.musicBrainzReleaseId?['musicbrainz-release:'+album.musicBrainzReleaseId]:[])];}
function named(state,name){return state.collections.some(c=>fold(c.name)===fold(name));}
function unique(state,name,suffix){
  if(suffix==='Imported'&&!named(state,name))return name;
  for(let i=1;;i++){const candidate=name+' ('+suffix+(i===1?'':' '+i)+')';if(!named(state,candidate))return candidate;}
}
export function albumMetadata(album){
  const date=String(album.releaseDate||album.originalYear||album.year||'');
  const precision=({4:'year',7:'month',10:'day'})[date.length]||'unknown';
  return {artist:album.artist,date,precision,genres:[...new Set([album.genre,album.genres,album.subgenre,album.subgenres].flat().filter(Boolean))]};
}
export function rankedAlbums(state,cid,selection){
  const rows=[];
  state.orders[cid].forEach((id,i)=>{if(!selection||selection.has(id))rows.push({id,rank:i+1,album:state.albums[id]});});
  return rows;
}
export function createCollection(state,name,ids=[],year=null,points=null){
  name=name.trim();if(!name||named(state,name))throw Error('Enter a unique collection name.');
  if(ids.some(id=>!Object.hasOwn(state.albums,id))||ids.length!==new Set(ids).size)throw Error('Album membership changed.');
  const id=crypto.randomUUID();
  state.collections.push({id,name,year,userId:state.user.id});state.orders[id]=[...ids];
  state.spatial[id]=points?structuredClone(points):seedPositions(id,ids);state.active=id;return id;
}
export function duplicateCollection(state,cid){
  const c=state.collections.find(c=>c.id===cid);return createCollection(state,unique(state,c.name,'Copy'),state.orders[cid],c.year,state.spatial[cid]);
}
export function addSelection(state,source,target,selection){
  if(source===target||!Object.hasOwn(state.orders,target))throw Error('Choose another collection.');
  const ids=rankedAlbums(state,source,selection).map(r=>r.id);
  if(!ids.length||ids.length!==selection.size)throw Error('The selection changed. Select the albums again.');
  const existing=new Set(state.orders[target]),added=ids.filter(id=>!existing.has(id));
  appendLibrary(state,target,added);return {added,skipped:ids.length-added.length};
}
export function exportSnapshot(state,cid,selection){
  const collection=pick(state.collections.find(c=>c.id===cid),['id','name','year']);
  const rows=rankedAlbums(state,cid,selection).map(({id,rank,album})=>({id,rank,album:pick(album,albumFields),releaseType:album.releaseType,trackCount:album.trackCount,point:pick(state.spatial[cid][id],layoutFields)}));
  return {collection,rows,selected:Boolean(selection)};
}
export function portableFile({collection,rows}){
  return {format:'mood-garden-collection',schema:1,appVersion:globalThis.MOOD_GARDEN_VERSION,exportedAt:new Date().toISOString(),collection,
    order:rows.map(r=>r.id),albums:Object.fromEntries(rows.map(r=>[r.id,r.album])),spatial:Object.fromEntries(rows.map(r=>[r.id,r.point]))};
}
export function importCollection(state,file){
  if(file?.format!=='mood-garden-collection'||file.schema!==1)throw Error('Choose a supported Mood Garden collection file.');
  const {collection:c,order,albums,spatial}=file;
  if(!c||typeof c.id!=='string'||!c.id.trim()||typeof c.name!=='string'||!Array.isArray(order)||!albums||!spatial||Object.keys(albums).length!==order.length)throw Error('Incomplete collection.');
  const key='incoming';
  validateArchive({user:{id:key},version:3,active:key,collections:[{id:key,name:c.name,year:c.year,userId:key}],albums,orders:{[key]:order},spatial:{[key]:spatial},library:order,relationships:[]});
  const aliases=new Map();
  function index(alias,id){if(aliases.has(alias)&&aliases.get(alias)!==id)aliases.set(alias,null);else aliases.set(alias,id);}
  for(const a of Object.values(state.albums))for(const alias of identifiers(a))index(alias,a.id);
  const ids=[],points=Object.create(null),newAlbums=[],seen=new Set();
  for(const old of order){
    const a=pick(albums[old],albumFields);
    if(a.musicBrainzReleaseId&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(a.musicBrainzReleaseId))throw Error('Invalid release identifier.');
    for(const field of ['releaseDate','genre','subgenre','originalYear','genres','subgenres']){
      const v=a[field];if(v==null)continue;
      if(!(typeof v==='string'||(field==='originalYear'&&Number.isInteger(v))||(['genres','subgenres'].includes(field)&&Array.isArray(v)&&v.every(t=>typeof t==='string'))))throw Error('Invalid album metadata.');
    }
    const keys=identifiers(a),matches=new Set(keys.filter(k=>aliases.has(k)).map(k=>aliases.get(k)));
    if(matches.size>1||matches.has(null))throw Error('Conflicting album identifiers.');
    const match=matches.size?state.albums[[...matches][0]]:null;
    const conflict=match&&a.musicBrainzReleaseId&&match.musicBrainzReleaseId&&a.musicBrainzReleaseId!==match.musicBrainzReleaseId;
    const id=matches.size&&!conflict?[...matches][0]:old;if(seen.has(id))throw Error('Duplicate album identity in collection.');
    seen.add(id);ids.push(id);points[id]=pick(spatial[old],layoutFields);
    for(const alias of keys)index(alias,id);
    if(!Object.hasOwn(state.albums,id))newAlbums.push(a);
  }
  for(const album of newAlbums)state.albums[album.id]=album;
  state.library=[...new Set([...state.library,...ids.filter(id=>!id.startsWith('sample:'))])];
  return createCollection(state,unique(state,c.name.trim(),'Imported'),ids,c.year,points);
}
export function csv(rows,spreadsheet=false){
  const cell=value=>{
    let s=String(value??'');
    if(spreadsheet&&(/^[\s\uFEFF]*[=+@-]/u.test(s)||/^[\t\r\n]/.test(s)))s="'"+s;
    return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
  };
  return rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
export function ordered(snapshot,reverse){return reverse?[...snapshot.rows].reverse():snapshot.rows;}
export function rankedFile(snap,format,reverse){
  const rows=ordered(snap,reverse);
  if(format==='json')return JSON.stringify(portableFile(snap),null,2);
  if(format==='text')return [snap.collection.name,'Exported from Mood Garden','',...rows.map(({rank,album:a})=>rank+'. '+a.artist+' — '+a.title+(a.year?' ('+a.year+')':''))].join('\n')+'\n';
  return csv([['rank','title','artist','year','release_date'],...rows.map(({rank,album:a})=>[rank,a.title,a.artist,a.year,albumMetadata(a).date])],true);
}
export function filename(snap,format,reverse,partial=false){
  const name=snap.collection.name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}._-]+/gu,'-').replace(/^[. -]+|[. -]+$/g,'').slice(0,120)||'Collection';
  const safe=/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name)?'_'+name:name;
  return safe+(snap.selected?'-selection-'+snap.rows.length:'')+(reverse&&format!=='json'?'-countdown':'')+(partial?'-partial':'')+({json:'.moodgarden.json',album:'-albums.csv',text:'-ranked-list.txt',playlist:'-playlist.csv'})[format];
}
