import {catalogDetails,confirmedReleases,editions,groupId,resolveAlbum,shortlist} from './playlist.js';
import {albumMetadata} from './collections.js';

export const enrichmentFields={date:'Release date',genres:'Album genres',country:'Release country',tracks:'Track count',duration:'Complete runtime'};
const knownDate=value=>typeof value==='string'&&/^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(value);
const names=items=>(items||[]).filter(x=>x.count==null||x.count>0).map(x=>x.name).filter(x=>typeof x==='string'&&x.trim());
const recent=30*86400000;
export function missingFields(album,fields,retry=false){
  const missing={date:albumMetadata(album).precision!=='day',genres:!albumMetadata(album).genres.length,
    country:!album.releaseCountry,tracks:!(album.trackCount>0),duration:!(album.runtimeMs>0)};
  return fields.filter(k=>missing[k]&&(retry||!(Date.now()-album.metadataMisses?.[k]<recent)));
}
const services={catalogDetails,confirmedReleases,editions,resolveAlbum};
export async function enrichRecord(album,fields,listing,signal,api=services){
  const patch={},sources={...album.metadataSources},filled=new Set();
  function put(field,key,value,source){
    if(value==null||value==='')return;
    patch[key]=value;sources[key]=source;filled.add(field);
  }
  function dates(value,scope,id){
    if(!knownDate(value))return;
    const original=scope==='group',key=original?'originalReleaseDate':'editionReleaseDate';
    const provenance='MusicBrainz '+scope+' '+id;
    if(!album[key]||value.startsWith(album[key])){patch[key]=value;sources[key]=provenance;}
    const old=patch.releaseDate||albumMetadata(album).date;
    if((!old||value.startsWith(old))&&value.length>old.length&&
        !(original&&(patch.releaseDateSource||album.releaseDateSource)?.includes('edition'))&&
        !(!original&&(patch.releaseDateSource||album.releaseDateSource)?.includes('group'))){
      put('date','releaseDate',value,provenance);patch.releaseDateSource=original?'MusicBrainz release group':'MusicBrainz edition';
    }
  }
  function trackFields(tracks,provenance){
    if(!tracks?.length)return;
    if(fields.includes('tracks'))put('tracks','trackCount',tracks.length,provenance);
    if(fields.includes('duration')&&tracks.every(t=>Number.isFinite(t.duration)&&t.duration>0))
      put('duration','runtimeMs',tracks.reduce((n,t)=>n+t.duration,0),provenance);
  }
  let gid=groupId(album),failure,availableEditions,options=[];
  try{
    // A more precise date or track count changes the playlist cache signature.
    // Carry an explicitly confirmed ID onto the library record before that happens.
    if(listing&&!album.musicBrainzReleaseId&&api.confirmedReleases){
      const [id]=await api.confirmedReleases([album]);
      if(id)patch.musicBrainzReleaseId=id;
    }
    trackFields(listing,'Confirmed release listing');
    const groupWanted=fields.some(k=>['date','genres'].includes(k));
    // Group metadata can be unambiguous even when multiple editions have different track lists.
    if(groupWanted&&!gid&&!album.musicBrainzReleaseId){
      availableEditions=await api.editions(album,signal);
      const viable=shortlist(album,availableEditions).filter(c=>c.strong);
      if(viable.length&&viable.every(c=>c.group&&c.group===viable[0].group))gid=viable[0].group;
    }
    let group;
    async function readGroup(){
      group=await api.catalogDetails('group-details',gid,signal);
      patch.musicBrainzGroupId=gid;
      if(fields.includes('genres')){
        const genres=names(group.genres);if(genres.length)put('genres','genres',genres,'MusicBrainz release group '+gid);
        if(names(group.tags).length)patch.releaseTags=names(group.tags);
      }
      if(fields.includes('date'))dates(group['first-release-date'],'group',gid);
    }
    if(gid&&groupWanted)await readGroup();
    if(fields.some(k=>!filled.has(k)&&(!gid||k!=='genres'||album.musicBrainzReleaseId))){
      const match=await api.resolveAlbum(album,signal,availableEditions);
      if(match.confidence!=='high')options=match.options||[];
      if(match.confidence==='high'){
        const edition=await api.catalogDetails('release',match.id,signal);
        const releaseGroup=edition['release-group']?.id;
        if(gid&&releaseGroup&&gid!==releaseGroup)throw Error('Conflicting release groups.');
        if(!gid&&releaseGroup){gid=releaseGroup;patch.musicBrainzGroupId=gid;if(groupWanted)await readGroup();}
        const origin='MusicBrainz edition '+match.id;
        trackFields(match.tracks,origin);
        // Equivalent track listings can be released on different dates and in different countries.
        const exact=['manual','exact'].includes(match.source)||match.options?.length===1;
        if(exact){
          patch.musicBrainzReleaseId=match.id;
          if(fields.includes('country'))put('country','releaseCountry',edition.country,origin);
          if(fields.includes('date'))dates(edition.date,'edition',match.id);
          if(fields.includes('genres')&&!filled.has('genres')&&names(edition.genres).length)put('genres','genres',names(edition.genres),origin);
        }
      }
    }
  }catch(e){signal.throwIfAborted();failure=e.message;}
  signal.throwIfAborted();
  patch.metadataSources=sources;
  const misses={...album.metadataMisses};
  for(const k of fields){
    if(filled.has(k)&&!(k==='date'&&patch.releaseDate?.length!==10))delete misses[k];else if(!failure)misses[k]=Date.now();
  }
  patch.metadataMisses=misses;
  return {patch,options,filled:[...filled],failure,unresolved:fields.filter(k=>!filled.has(k))};
}
