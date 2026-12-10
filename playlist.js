import {csv} from './collections.js';

const credit=credits=>(credits||[]).map(c=>(c.name||c.artist?.name||'')+(c.joinphrase||'')).join('');
export function releaseTracks(release){
  const tracks=[];
  for(const disc of [...release.media||[]].sort((a,b)=>a.position-b.position)){
    if(!disc.tracks?.length||disc.tracks.length!==disc['track-count'])throw Error('Incomplete release track listing.');
    for(const t of [...disc.tracks].sort((a,b)=>a.position-b.position)){
      const rec=t.recording||{},title=t.title||rec.title;
      if(!title)throw Error('Missing track title.');
      tracks.push({recording:rec.id||'',duration:t.length||rec.length||0,title,artist:credit(t['artist-credit'])||credit(rec['artist-credit'])||credit(release['artist-credit']),album:release.title,isrc:rec.isrcs?.find(v=>/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(v))||''});
    }
  }
  if(!tracks.length)throw Error('No track listing available.');
  if(release.country)tracks[0].releaseCountry=release.country;
  return tracks;
}
export function playlistCSV(listings){return csv([['title','artist','album','isrc'],...listings.flatMap(tracks=>tracks.map(t=>[t.title,t.artist,t.album,t.isrc]))]);}
let connection;
async function cache(key,value){
  connection??=new Promise((resolve,reject)=>{const req=indexedDB.open('mood-garden-release-cache',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('releases');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  }).catch(error=>{connection=undefined;throw error;});
  const db=await connection;
  return new Promise((resolve,reject)=>{const tx=db.transaction('releases',value===undefined?'readonly':'readwrite'),store=tx.objectStore('releases');
    const req=value===undefined?store.get(key):store.put(value,key);
    tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error('Release cache unavailable.'));
  });
}
export const groupId=album=>album.musicBrainzGroupId||[album.id,...album.aliases||[]].find(k=>k.startsWith('musicbrainz:'))?.slice('musicbrainz:'.length);
const signature=a=>JSON.stringify([a.title,a.artist,a.releaseDate,a.year,a.releaseType,a.trackCount,groupId(a),a.musicBrainzReleaseId]);
async function previous(album){
  const entry=await cache('album:'+album.id);
  if(typeof entry==='string')return {id:entry,source:'manual',label:entry};
  return entry?.signature===signature(album)?entry:null;
}
export async function confirmedReleases(albums){
  return Promise.all(albums.map(async album=>{
    const entry=await previous(album);
    return ['manual','exact'].includes(entry?.source)?entry.id:null;
  }));
}
function pause(ms,signal){return new Promise((resolve,reject)=>{
  signal.throwIfAborted();const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);signal.addEventListener('abort',abort,{once:true});
});}
let nextRequest=0;
async function request(params,signal){
  for(let attempt=0;attempt<3;attempt++){
    const start=Math.max(Date.now(),nextRequest);nextRequest=start+1150;await pause(start-Date.now(),signal);
    const response=await fetch('/api/track-metadata?'+new URLSearchParams(params),{signal});
    if(response.ok)return response.json();
    if(![429,502,503,504].includes(response.status)||attempt===2)throw Error('Catalog unavailable ('+response.status+').');
    const header=response.headers.get('Retry-After');
    const retry=Number(header)||Math.max(0,(Date.parse(header)-Date.now())/1000)||2**(attempt+1);
    if(retry>30)throw Error('Catalog is busy. Retry later.');
    await pause(retry*1000,signal);
  }
}
export async function editions(album,signal){
  const group=groupId(album);
  let releases=[];
  if(group){
    for(let offset=0;;){
      const page=await request({kind:'group',id:group,offset},signal);
      releases.push(...page.releases);offset+=page.releases.length;
      if(!page.releases.length||offset>=page['release-count'])break;
    }
  }else{
    const data=await request({kind:'search',title:album.title,artist:album.artist},signal);releases=data.releases||[];
  }
  return releases.map(r=>({...r,label:[r.title,credit(r['artist-credit']),r.date,r.country,r.disambiguation,r.status,r.media?.map(m=>m.format).filter(Boolean).join('/'),(r['track-count']||r.media?.reduce((n,m)=>n+(m['track-count']||0),0)||'?')+' tracks'].filter(Boolean).join(' · ')+(r.media?.length?' · '+r.media.length+' disc(s)':'')+' · '+r.id.slice(0,8)}));
}
const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const editionTags=text=>[...new Set([...normalize(text).matchAll(/\b(deluxe|expanded|anniversary|bonus|remix|remastered|remaster|live edition)\b/g)].map(m=>m[1].replace('remastered','remaster')))].sort().join(' ');
function evidence(album,r){
  const expectedGroup=groupId(album), group=r['release-group']||{};
  const type=normalize(album.releaseType||(expectedGroup&&group['primary-type'])||(/\bep$/i.test(album.title)?'ep':'album'));
  const actualType=normalize(group['primary-type']);
  const title=normalize(album.title)===normalize(r.title),artist=normalize(album.artist)===normalize(credit(r['artist-credit']));
  const tags=editionTags(album.title),candidateTags=editionTags(r.title+' '+(r.disambiguation||''));
  const count=r['track-count']||r.media?.reduce((n,m)=>n+(m['track-count']||0),0);
  const official=r.status==='Official',year=String(r.date||'').slice(0,4);
  const compatible=title&&artist&&(!actualType||actualType===type)&&tags===candidateTags&&
    (!expectedGroup||!group.id||expectedGroup===group.id)&&(!r.status||official)&&(!album.trackCount||!count||count===album.trackCount);
  const strong=official&&(!!expectedGroup||actualType===type);
  return {r,compatible,strong,group:group.id||expectedGroup,score:Number(strong)*8+Number(!!album.trackCount&&album.trackCount===count)*4+
    Number(!!year&&year===String(album.year))*2+Number(r.media?.some(m=>m.format==='Digital Media')||false)};
}
export function shortlist(album,options){
  const viable=options.map(r=>evidence(album,r)).filter(c=>c.compatible)
    .sort((a,b)=>b.score-a.score||a.r.id.localeCompare(b.r.id));
  if(!groupId(album)&&new Set(viable.map(c=>c.group)).size>1)return [];
  return viable;
}
export function equivalent(a,b){
  return a.length===b.length&&a.every((t,i)=>{
    const u=b[i];
    if(t.recording&&u.recording)return t.recording===u.recording;
    return !!t.artist&&!!u.artist&&normalize(t.title)===normalize(u.title)&&normalize(t.artist)===normalize(u.artist)&&
      (!t.duration||!u.duration||Math.abs(t.duration-u.duration)<=2000);
  });
}
export async function catalogDetails(kind,id,signal){
  const key='detail:'+kind+':'+id;
  const cached=await cache(key);
  if(cached)return cached;
  const data=await request({kind,id},signal);
  if(data.id!==id)throw Error('Catalog returned a different release identifier.');
  await cache(key,data);return data;
}
async function listing(id,signal){
  let tracks=await cache('release:'+id);
  if(!tracks){tracks=releaseTracks(await catalogDetails('release',id,signal));await cache('release:'+id,tracks);}
  signal.throwIfAborted();return tracks;
}
async function remember(album,pick,tracks,source,signal){
  signal.throwIfAborted();
  const entry={id:pick.id,label:pick.label||pick.id,source,signature:signature(album)};
  await cache('album:'+album.id,entry);
  return {...entry,tracks,confidence:source==='suggested'?'moderate':'high'};
}
export async function confirmEdition(album,pick,signal){
  return remember(album,pick,await listing(pick.id,signal),'manual',signal);
}
export async function resolveAlbum(album,signal,availableEditions){
  const saved=await previous(album);
  const known=saved?.source==='manual'?saved:album.musicBrainzReleaseId?{id:album.musicBrainzReleaseId,source:'exact'}:saved;
  if(known){
    const tracks=await listing(known.id,signal);
    if(known.signature===signature(album))return {...known,tracks,confidence:known.source==='suggested'?'moderate':'high'};
    return remember(album,known,tracks,known.source,signal);
  }
  const options=availableEditions??await editions(album,signal),candidates=shortlist(album,options);
  const samples=[];
  for(const c of candidates.slice(0,3)){
    try{
      const tracks=await listing(c.r.id,signal);
      if(!album.trackCount||tracks.length===album.trackCount)samples.push({...c,tracks});
    }
    catch(error){signal.throwIfAborted();if(!/Incomplete release|No track listing|Missing track title/.test(error.message))throw error;}
  }
  if(!samples.length)return {options,confidence:'low'};
  const best=samples[0];
  if(samples.some(c=>c.score===best.score&&!equivalent(best.tracks,c.tracks)))return {options,confidence:'low'};
  const certain=best.strong&&candidates.length<=3&&samples.every(c=>equivalent(best.tracks,c.tracks));
  const result=await remember(album,best.r,best.tracks,certain?'automatic':'suggested',signal);
  return {...result,options};
}

// Batch local reads for Statistics. Never consult the catalog on this path.
export async function cachedListings(albums){
  const result=new Map();if(!albums.length)return result;
  await cache('album:'+albums[0].id);
  const db=await connection;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('releases'),store=tx.objectStore('releases');
    for(const album of albums){
      const q=store.get('album:'+album.id);
      q.onsuccess=()=>{
        const entry=q.result;
        const id=typeof entry==='string'?entry:entry?.signature===signature(album)&&entry?.source!=='suggested'?entry.id:album.musicBrainzReleaseId;
        if(!id)return;
        const tracks=store.get('release:'+id);
        tracks.onsuccess=()=>{if(tracks.result?.length)result.set(album.id,tracks.result);};
      };
    }
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  });
  return result;
}
