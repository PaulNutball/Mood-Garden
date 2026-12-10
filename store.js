import {sampleAlbums} from './demo.js';

import {seedPositions, sizeFor} from './universe-layout.js';

const legacyKey = 'mood-garden.rankings.v1';
const dbName = 'mood-garden-archive';
const storeName = 'archives';
const archiveKey = 'personal';
let connection;
let channel;
const listeners = new Set();

function initial() {
  const userId = crypto.randomUUID();
  return {
    version: 2, revision: 0, user: {id:userId},
    albums: Object.fromEntries(sampleAlbums.map(album => [album.id, album])),
    collections: [{id:'sample', userId, name:'Studio selections', year:null, sample:true}],
    orders: {sample:sampleAlbums.map(album => album.id)},
    library: [], relationships: [], active:'sample'
  };
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = id => typeof id === 'string' && id.trim() && !Object.hasOwn(Object.prototype, id) && id !== 'prototype';
const validText = value => typeof value === 'string' && value.trim();
const validYear = value => value == null || value === '' || /^\d{4}$/.test(String(value));
function validImage(value) {
  if (!value) return true;
  if (typeof value !== 'string') return false;
  if (/^assets\/[\w.-]+\.(jpg|jpeg|webp|png)$/i.test(value)) return true;
  try {const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password;}
  catch {return false;}
}

export function validateArchive(state) {
  function check(ok, detail) {if (!ok) throw new Error('Invalid archive. ' + detail);}
  check(isRecord(state) && [1,2,3].includes(state.version), 'Unsupported format or version.');
  check(isRecord(state.user) && validId(state.user.id), 'Missing archive owner.');
  check(isRecord(state.albums) && isRecord(state.orders), 'Missing album or ranking records.');
  for (const [id, a] of Object.entries(state.albums)) {
    check(validId(id) && isRecord(a) && a.id === id && validText(a.title) && validText(a.artist), 'Invalid album record.');
    check(validYear(a.year) && validImage(a.image), 'Invalid album year or artwork URL.');
    check(a.aliases === undefined || Array.isArray(a.aliases) && a.aliases.every(validId), 'Invalid album identifiers.');
  }
  const knownAlbums = ids => Array.isArray(ids) && new Set(ids).size === ids.length &&
    ids.every(id => validId(id) && Object.hasOwn(state.albums, id));
  check(Array.isArray(state.collections) && state.collections.length, 'Missing collections.');
  const collections = new Set();
  for (const c of state.collections) {
    check(isRecord(c) && validId(c.id) && validText(c.name) && validYear(c.year) && c.userId === state.user.id, 'Invalid collection.');
    check(!collections.has(c.id) && Object.hasOwn(state.orders,c.id) && knownAlbums(state.orders[c.id]), 'Invalid ranking order.');
    collections.add(c.id);
  }
  check(Object.keys(state.orders).every(id => collections.has(id)) && collections.has(state.active), 'Unknown collection.');
  check(knownAlbums(state.library) && Array.isArray(state.relationships), 'Invalid library or relationships.');
  if(state.version===3){
    check(isRecord(state.spatial), 'Missing cover positions.');
    for(const cid of collections){
      const points=state.spatial[cid], ids=state.orders[cid];
      check(isRecord(points) && Object.keys(points).length===ids.length,'Incomplete collection layout.');
      let y=-Infinity;
      for(const id of ids){
        const p=points[id];
        check(isRecord(p) && [p.x,p.y,p.size,p.tilt].every(Number.isFinite) && p.size>0 &&
          typeof p.manual==='boolean' && p.y>=y,'Invalid cover position, size or order.');
        y=p.y;
      }
    }
  }
  if(state.reflections!==undefined){
    check(Array.isArray(state.reflections),'Invalid Reflection sessions.');
    const active=new Set(),sessionIds=new Set();
    for(const s of state.reflections){
      check(isRecord(s)&&[1,2,3,4].includes(s.version)&&validId(s.id)&&!sessionIds.has(s.id)&&collections.has(s.cid)&&knownAlbums(s.baseline)&&knownAlbums(s.ids)&&s.ids.length>=2,'Invalid Reflection scope.');
      if(s.version>=2)check(s.engine===s.version&&knownAlbums(s.seeding)&&s.seeding.length===s.ids.length&&s.seeding.every(id=>s.ids.includes(id)),'Invalid bracket seeding.');
      sessionIds.add(s.id);
      const ids=new Set(s.ids),base=new Set(s.baseline),pair=p=>Array.isArray(p)&&p.length===2&&p[0]!==p[1]&&p.every(id=>ids.has(id));
      check(s.ids.every(id=>base.has(id))&&pair(s.pair)&&Number.isFinite(s.seed)&&typeof s.date==='string'&&['active','accepted','discarded','finished','restored'].includes(s.status)&&['Minimal','Bracket','Organic Universe'].includes(s.mode)&&(s.depth===undefined||['Quick','Deep','Open'].includes(s.depth))&&['Adaptive','Random','Existing ranking','Musical similarity','Current Ranking','Nearby Rankings','Mixed'].includes(s.method),'Invalid Reflection settings.');
      check(!s.lastApplied||knownAlbums(s.lastApplied)&&s.lastApplied.length===base.size&&s.lastApplied.every(id=>base.has(id)),'Invalid saved session ranking.');
      check(!s.adjustments||Array.isArray(s.adjustments)&&s.adjustments.every(arr=>knownAlbums(arr)&&arr.length===ids.size&&arr.every(id=>ids.has(id))),'Invalid adjustment history.');
      if(s.cleanupUndo!==undefined)check(Array.isArray(s.cleanupUndo)&&s.cleanupUndo.every(c=>isRecord(c)&&base.has(c.id)&&Number.isFinite(c.before)&&Number.isFinite(c.after)),'Invalid cleanup history.');
      check(!s.refined||knownAlbums(s.refined)&&s.refined.length===ids.size&&s.refined.every(id=>ids.has(id)),'Invalid emerging order.');
      check(Array.isArray(s.events)&&s.events.every(e=>isRecord(e)&&pair(e.pair)&&['left','right','same','skip'].includes(e.choice)&&(e.note===undefined||typeof e.note==='string')&&(s.version===1||e.slot==null||typeof e.slot==='string'&&/^(Primary path|Rediscovery path|Final reflection)-[1-9]\d*-\d+$/.test(e.slot))),'Invalid pairing history.');
      if(s.status==='active'){check(!active.has(s.cid),'Duplicate active Reflection.');active.add(s.cid);}
    }
  }
  return state;
}

export function upgrade(state){
  validateArchive(state);
  if(state.version===3)return state;
  const spatial=Object.fromEntries(state.collections.map(c=>[c.id,seedPositions(c.id,state.orders[c.id])]));
  return {...state, version:3, spatial, history:{}};
}

function database() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {db.close(); connection = undefined;};
        resolve(db);
      };
    }).catch(error => {connection = undefined; throw error;});
  }
  return connection;
}

// Read, compare and write in one IndexedDB transaction, including first-run migration.
async function transaction(mode, action) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName,mode);
    const records = tx.objectStore(storeName);
    const request = records.get(archiveKey);
    let result, failure;
    request.onsuccess = () => {
      try {result = action(request.result, records);}
      catch (error) {failure = error; tx.abort();}
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error('Archive transaction interrupted.'));
  });
}

function partitionSessions(state,records){
  const active=[];
  state.reflectionIndex??=[];
  for(const s of state.reflections||[]){
    if(s.status==='active'){active.push(s);continue;}
    records.put(s,'reflection:'+s.id);
    state.reflectionIndex.push({id:s.id,cid:s.cid,date:s.date,status:s.status,completed:Boolean(s.completed),count:s.events.length});
  }
  state.reflections=active;
}
export async function archivedReflection(id){
  const db=await database();
  return new Promise((resolve,reject)=>{const q=db.transaction(storeName).objectStore(storeName).get('reflection:'+id);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
}
export async function readBackupSnapshot(){
  await readStore();
  return transaction('readonly',(state,records)=>{
    const missing=[];
    for(const item of state.reflectionIndex||[]){
      const q=records.get('reflection:'+item.id);
      q.onsuccess=()=>{
        if(q.result)state.reflections.push(q.result);
        else missing.push(item);
      };
    }
    delete state.reflectionIndex;return {state,missing};
  });
}
const journalPrefix='mood-garden.pending-reflection.';
export async function persistDecision(entry){
  const key=journalPrefix+entry.id;
  localStorage.setItem(key,JSON.stringify(entry));
  const result=await recoverEntry(key,entry);
  if(!result.applied)throw Error('The session or collection changed. Your newer ranking was preserved.');
  emit(result.state);if(typeof BroadcastChannel==='function')getChannel().postMessage(result.state.revision);
  return result.state;
}
async function recoverEntry(key,entry){
  const {applyDecision}=await import('./live-reflection.js');
  const result=await transaction('readwrite',(state,records)=>{
    checkRevision(state);
    if(state.epoch!==entry.epoch)return {applied:false,state};
    const applied=applyDecision(state,entry);
    if(applied){const cid=state.reflections.find(s=>s.id===entry.session).cid;if(state.history?.[cid])state.history[cid].redo=[];state.revision++;validateArchive(state);records.put(state,archiveKey);}
    return {applied:applied||state.reflections?.some(s=>s.lastDecision===entry.id),state};
  });
  if(result.applied)localStorage.removeItem(key);return result;
}
function pendingEntries(){
  return Object.keys(localStorage).filter(k=>k.startsWith(journalPrefix)).map(key=>({key,raw:localStorage.getItem(key)}));
}
export function journalPlan(records){
  const ready=[],issues=[],blocked=new Map();
  for(const record of records){
    let e;
    try{e=JSON.parse(record.raw);}catch{}
    if(!e||!validId(e.id)||record.key!==journalPrefix+e.id||!validId(e.session)||!Number.isSafeInteger(e.length)||e.length<0||
      !Array.isArray(e.pair)||e.pair.length!==2||!e.pair.every(validId)||e.pair[0]===e.pair[1]||
      !validText(e.slot)||!['left','right','same','skip'].includes(e.choice)||(e.note!==undefined&&typeof e.note!=='string')){
      issues.push(record);
      if(validId(e?.session))blocked.set(e.session,Math.min(blocked.get(e.session)??Infinity,Number.isSafeInteger(e.length)?e.length:0));
    }else ready.push({...record,entry:e});
  }
  ready.sort((a,b)=>a.entry.length-b.entry.length);
  const counts=new Map();
  for(const {entry:e} of ready){
    const key=JSON.stringify([e.session,e.length]);
    if(counts.has(key))blocked.set(e.session,Math.min(blocked.get(e.session)??Infinity,e.length));
    counts.set(key,true);
  }
  return {ready,issues,blocked};
}
async function replayJournal(){
  const {ready,issues,blocked}=journalPlan(pendingEntries());
  for(const r of ready){
    const e=r.entry;
    if(e.length<(blocked.get(e.session)??Infinity)){
      try{if((await recoverEntry(r.key,e)).applied)continue;}catch{}
    }
    blocked.set(e.session,Math.min(blocked.get(e.session)??Infinity,e.length));issues.push(r);
  }
  if(issues.length&&typeof document!=='undefined'&&!document.getElementById('journal-warning')){
    const note=document.createElement('aside');note.id='journal-warning';note.setAttribute('role','status');
    note.textContent=issues.length+' pending Reflection decision(s) could not be restored. Your saved library is available. ';
    const save=document.createElement('button');save.textContent='Download pending decisions';
    save.onclick=()=>downloadRecovery(issues.map(({key,raw})=>({key,raw})));
    note.append(save);document.querySelector('header')?.after(note);
  }
}
export function downloadRecovery(data){
  const a=document.createElement('a');a.download='mood-garden-recovery.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
export async function readStore(){
  const initialState=await loadCommitted();
  if(!pendingEntries().length)return initialState;
  await replayJournal();
  return loadCommitted();
}
let checkedRevision,checkedOwner,checkedEpoch;
function checkStored(state){
  validateArchive(state);
  if(!Number.isSafeInteger(state.revision)||state.revision<0)throw Error('Invalid archive revision.');
  if(state.reflectionIndex!==undefined){
    const ids=new Set((state.reflections||[]).map(s=>s.id));
    if(!Array.isArray(state.reflectionIndex))throw Error('Invalid Reflection index.');
    for(const item of state.reflectionIndex){
      if(!isRecord(item)||!validId(item.id)||ids.has(item.id)||!Object.hasOwn(state.orders,item.cid)||
        !validId(item.cid)||(item.count!==undefined&&(!Number.isSafeInteger(item.count)||item.count<0)))throw Error('Invalid archived Reflection reference.');
      ids.add(item.id);
    }
  }
  return state;
}
function checkRevision(state){
  if(!state||checkedRevision===undefined||checkedRevision!==state.revision||checkedOwner!==state.user?.id||checkedEpoch!==state.epoch){
    checkStored(state);checkedRevision=state.revision;checkedOwner=state.user.id;checkedEpoch=state.epoch;
  }
}
export async function rawRecovery(){
  const db=await database();
  const records=await new Promise((resolve,reject)=>{
    const result=[],tx=db.transaction(storeName),q=tx.objectStore(storeName).openCursor();
    q.onsuccess=()=>{const cursor=q.result;if(cursor){result.push([cursor.key,cursor.value]);cursor.continue();}};
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error);
  });
  return {records,journal:pendingEntries(),legacy:localStorage.getItem(legacyKey)};
}
export async function replaceFromBackup(incoming,expected,oldExtras={}){
  const next=upgrade(structuredClone(incoming)),epoch=crypto.randomUUID();
  const preserved=await transaction('readwrite',(current,records)=>{
    if(expected!==null){
      if(current?.revision!==expected.revision||current?.epoch!==expected.epoch)throw Error('The archive changed. Choose the file again.');
    }else if(current!==undefined){
      let valid=true;try{checkStored(current);}catch{valid=false;}
      if(valid)throw Error('The archive is now available. Choose the file again.');
    }
    const journal=pendingEntries(),legacy=localStorage.getItem(legacyKey);
    records.add({current,journal,legacy,oldExtras},'recovery:'+epoch);
    // Preserve historical records before a restored session can reuse its key.
    const q=records.openCursor(IDBKeyRange.bound('reflection:','reflection;'));
    q.onsuccess=()=>{
      const c=q.result;
      if(c){records.add(c.value,'recovery:'+epoch+':'+c.key);c.delete();c.continue();return;}
      next.epoch=epoch;next.revision=Number.isSafeInteger(current?.revision)?current.revision+1:1;
      next.history={};next.reflectionIndex=[];partitionSessions(next,records);records.put(next,archiveKey);
    };
    return journal;
  });
  // The epoch also protects against interruption between commit and cleanup.
  for(const {key,raw} of preserved){
    try{if(localStorage.getItem(key)===raw)localStorage.removeItem(key);}catch{/* Previous bytes are in the recovery record. */}
  }
  if(typeof BroadcastChannel==='function')getChannel().postMessage(next.revision);
}
async function loadCommitted(){
  const saved=await transaction('readonly',data=>data);
  if(saved?.version===3&&saved.reflectionIndex!==undefined){checkRevision(saved);return saved;}
  return transaction('readwrite',(current,records)=>{
    const legacy=localStorage.getItem(legacyKey);
    if(current===undefined&&legacy===null&&pendingEntries().length)throw Error('Pending decisions exist without a committed archive. Restore a backup to continue.');
    const updated=upgrade(current!==undefined?current:(legacy===null?initial():{...validateArchive(JSON.parse(legacy)),version:2,revision:0}));
    partitionSessions(updated,records);records.put(updated,archiveKey);return updated;
  });
}

function emit(state) {
  for (const listener of listeners) listener(structuredClone(state));
}
// Additions start below the last cover. Removing an album leaves its neighbours in place.
function reconcileMembership(state) {
  for(const c of state.collections) {
    const ids=state.orders[c.id];
    const points=state.spatial[c.id] ??= {};
    if(ids.length && !Object.keys(points).length){
      state.spatial[c.id]=seedPositions(c.id,ids);
      continue;
    }
    let template;
    const keep=new Set(ids);
    for(const id of Object.keys(points)) if(!keep.has(id))delete points[id];
    ids.forEach((id,i)=>{
      if(points[id])return;
      const before=points[ids[i-1]];
      const size=sizeFor(i+1);
      template ??= seedPositions(c.id,ids);
      const candidate=template[id];
      const y=before && candidate.y<before.y ? before.y+(before.size+size)/2+24 : candidate.y;
      points[id]={...candidate,y};
    });
  }
}
function snapshot(state,cid){return {ids:state.orders[cid],points:state.spatial[cid]};}
export async function saveStore(state,options={}) {
  const saved = await transaction('readwrite', (current, records) => {
    checkRevision(current);
    if (!current || state.epoch!==current.epoch || state.revision !== current.revision) {
      throw new DOMException('The archive changed in another view. Retry your edit.', 'VersionError');
    }
    const next=options.replace?upgrade(state):state;
    const history=options.replace?{}:structuredClone(current.history || {});
    for(const id of Object.keys(history))if(!Object.hasOwn(next.orders,id))delete history[id];
    if(!options.replace)reconcileMembership(next);
    for(const c of next.collections){
      const cid=c.id;
      if(options.replace || !current.spatial?.[cid])continue;
      const old=snapshot(current,cid);
      if(options.direction && options.cid===cid){
        const undo=options.direction==='undo';
        const h=history[cid];
        const prior=h?.[undo?'undo':'redo'].pop();
        if(!prior)throw Error('No edit to restore.');
        h[undo?'redo':'undo'].push(old);
        next.orders[cid]=prior.ids;
        next.spatial[cid]=prior.points;
      } else if(!options.live&&JSON.stringify(old)!==JSON.stringify(snapshot(next,cid))){
        const h=history[cid] ??= {undo:[],redo:[]};
        h.undo.push(old);
        if(h.undo.length>32)h.undo.shift();
        h.redo=[];
      }
    }
    next.reflectionIndex=(options.replace?[]:next.reflectionIndex||[]).filter(r=>Object.hasOwn(next.orders,r.cid));
    const keep=new Set(next.reflectionIndex.map(r=>r.id));
    for(const item of current.reflectionIndex||[])if(!keep.has(item.id))records.delete('reflection:'+item.id);
    next.history=history;
    next.revision=current.revision+1;
    validateArchive(next);
    partitionSessions(next,records);
    records.put(next, archiveKey);
    return next;
  });
  state.revision = saved.revision;
  emit(saved);
  if (typeof BroadcastChannel === 'function') getChannel().postMessage(saved.revision);
  return saved;
}
function getChannel() {
  if (!channel) {
    channel = new BroadcastChannel(dbName);
    channel.onmessage = refreshWatchers;
  }
  return channel;
}
function refreshWatchers() {if (listeners.size) readStore().then(emit).catch(() => {});}
export function watchStore(listener) {
  listeners.add(listener);
  if (typeof BroadcastChannel === 'function') getChannel();
  window.addEventListener('focus', refreshWatchers);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('focus',refreshWatchers);
  };
}

function identityKeys(a){
  return [a.id,...a.aliases||[],...(a.musicBrainzReleaseId?['musicbrainz-release:'+a.musicBrainzReleaseId]:[])];
}
function indexAlbum(index,a){
  for(const key of identityKeys(a)){
    if(!index.has(key))index.set(key,a);
    else if(index.get(key)?.id!==a.id)index.set(key,null);
  }
}
export function identityIndex(state){
  const index=new Map();
  for(const a of Object.values(state.albums))indexAlbum(index,a);
  return index;
}
export function resolveAlbumId(state,album,index=identityIndex(state)){
  if(Object.hasOwn(state.albums,album.id))return album.id;
  const matches=new Set(identityKeys(album).filter(k=>index.has(k)).map(k=>index.get(k)));
  const [match]=matches;
  if(matches.size!==1||!match)return null;
  if(match.musicBrainzReleaseId&&album.musicBrainzReleaseId&&match.musicBrainzReleaseId!==album.musicBrainzReleaseId)return null;
  if(match.trackCount&&album.trackCount&&match.trackCount!==album.trackCount)return null;
  return match.id;
}

function ingest(state, albums, collectionId) {
  const index = identityIndex(state);
  const library = new Set(state.library);
  const ranked = collectionId ? new Set(state.orders[collectionId]) : library;
  const before = ranked.size;
  for (const album of albums) {
    const id = resolveAlbumId(state,album,index) || album.id;
    let existing = state.albums[id];
    if (!existing) {
      existing = state.albums[id] = {...album};
    } else {
      const aliases=[...new Set([...(existing.aliases||[]),album.id,...album.aliases||[]])].filter(key=>key!==id);
      if(aliases.length)existing.aliases=aliases;
      if(!existing.musicBrainzReleaseId&&album.musicBrainzReleaseId)existing.musicBrainzReleaseId=album.musicBrainzReleaseId;
      if (!existing.image && album.image) existing.image = album.image;
      if (album.releaseDate && (!existing.releaseDate || album.releaseDate.startsWith(existing.releaseDate))) {existing.releaseDate = album.releaseDate;if(album.releaseDateSource)existing.releaseDateSource=album.releaseDateSource;}
      for(const key of ['originalReleaseDate','editionReleaseDate','musicBrainzGroupId','releaseCountry','runtimeMs'])if(!existing[key]&&album[key])existing[key]=album[key];
      if (!existing.releaseType && album.releaseType) existing.releaseType=album.releaseType;
      if (!existing.trackCount && album.trackCount) existing.trackCount=album.trackCount;
      if (!existing.year && album.year) existing.year = album.year;
    }
    if(!library.has(id)&&!existing.addedAt)existing.addedAt=new Date().toISOString();
    if(album.genres?.length)existing.genres=[...new Set([...(existing.genres||[]),...album.genres])];
    indexAlbum(index,existing);
    ranked.add(id);
    if (!id.startsWith('sample:')) library.add(id);
  }
  if (collectionId) state.orders[collectionId] = [...ranked];
  state.library = [...library];
  return ranked.size - before;
}
export function addAlbums(state, collectionId, albums) {return ingest(state,albums,collectionId);}
export function addToLibrary(state, albums) {return ingest(state,albums,null);}

export function appendLibrary(state,cid,ids){
  const order=new Set(state.orders[cid]);
  for(const id of ids)if(Object.hasOwn(state.albums,id))order.add(id);
  state.orders[cid]=[...order];
}
