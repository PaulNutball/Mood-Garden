import {csv} from './collections.js';

const credit=credits=>(credits||[]).map(c=>(c.name||c.artist?.name||'')+(c.joinphrase||'')).join('');
export function releaseTracks(release){
  const tracks=[];
  for(const disc of [...release.media||[]].sort((a,b)=>a.position-b.position)){
    if(!disc.tracks?.length||disc.tracks.length!==disc['track-count'])throw Error('Incomplete release track listing.');
    for(const t of [...disc.tracks].sort((a,b)=>a.position-b.position)){
      const rec=t.recording||{},title=t.title||rec.title;
      if(!title)throw Error('Missing track title.');
      tracks.push({title,artist:credit(t['artist-credit'])||credit(rec['artist-credit'])||credit(release['artist-credit']),album:release.title,isrc:rec.isrcs?.find(v=>/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(v))||''});
    }
  }
  if(!tracks.length)throw Error('No track listing available.');return tracks;
}
export function playlistCSV(listings){return csv([['title','artist','album','isrc'],...listings.flatMap(tracks=>tracks.map(t=>[t.title,t.artist,t.album,t.isrc]))]);}
let connection;
async function cache(key,value){
  connection??=new Promise((resolve,reject)=>{const req=indexedDB.open('mood-garden-release-cache',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('releases');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  const db=await connection;
  return new Promise((resolve,reject)=>{const tx=db.transaction('releases',value===undefined?'readonly':'readwrite'),store=tx.objectStore('releases');
    const req=value===undefined?store.get(key):store.put(value,key);
    tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error('Release cache unavailable.'));
  });
}
export const confirmedRelease=id=>cache('album:'+id);
export async function confirmedReleases(ids){
  if(!ids.length)return [];
  // Open the cache through the same connection and read the batch in one transaction.
  const first=await confirmedRelease(ids[0]);if(ids.length===1)return [first];
  const db=await connection;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('releases'),store=tx.objectStore('releases');
    const rest=ids.slice(1).map(id=>store.get('album:'+id));
    tx.oncomplete=()=>resolve([first,...rest.map(r=>r.result)]);tx.onabort=()=>reject(tx.error);
  });
}
export async function cachedTracks(id){const release=await confirmedRelease(id);return release?cache('release:'+release):null;}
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
  const group=[album.id,...album.aliases||[]].find(k=>k.startsWith('musicbrainz:'));
  let releases=[];
  if(group){
    for(let offset=0;;){
      const page=await request({kind:'group',id:group.slice('musicbrainz:'.length),offset},signal);
      releases.push(...page.releases);offset+=page.releases.length;
      if(!page.releases.length||offset>=page['release-count'])break;
    }
  }else{
    const data=await request({kind:'search',title:album.title,artist:album.artist},signal);releases=data.releases||[];
  }
  return releases.map(r=>({id:r.id,label:[r.title,credit(r['artist-credit']),r.date,r.country,r.disambiguation,r.status,r.media?.map(m=>m.format).filter(Boolean).join('/'),(r['track-count']||r.media?.reduce((n,m)=>n+(m['track-count']||0),0)||'?')+' tracks'].filter(Boolean).join(' · ')+(r.media?.length?' · '+r.media.length+' disc(s)':'')+' · '+r.id.slice(0,8)}));
}
export async function confirmEdition(album,id,signal){
  let tracks=await cache('release:'+id);
  if(!tracks){tracks=releaseTracks(await request({kind:'release',id},signal));await cache('release:'+id,tracks);}
  signal.throwIfAborted();await cache('album:'+album.id,id);return tracks;
}
