import {filename,ordered,rankedFile} from './collections.js';
import {resolveAlbum,confirmedReleases,confirmEdition,editions,playlistCSV} from './playlist.js';

function node(tag,text){const el=document.createElement(tag);if(text)el.textContent=text;return el;}
function button(root,label,fn){const b=node('button',label);b.type='button';b.onclick=fn;root.append(b);return b;}
function select(root,label,options){
  const field=node('label',label),s=node('select');options.forEach(([key,text])=>s.add(new Option(text,key)));field.append(s);root.append(field);return s;
}
function download(name,data,type){
  const a=node('a');a.href=URL.createObjectURL(new Blob([data],{type:type+';charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
export function exportPanel(root,snap,close){
  const controller=new AbortController(),signal=controller.signal;
  root.replaceChildren();root.append(node('h3','Export '+(snap.selected?'selection':'collection')),node('p',snap.collection.name+' · '+snap.rows.length+' albums'));
  const format=select(root,'Format',[['album','Ranked album CSV'],['playlist','Playlist track CSV'],['text','Ranked plain text'],['json','Mood Garden collection JSON']]);
  const order=select(root,'Album order',[['normal','Highest rank first'],['reverse','Countdown']]);
  const preference=select(root,'Release matching',[['auto','Automatic'],['review','Review all'],['strict','Strict automatic']]);
  const albumFor=row=>({...row.album,releaseType:row.releaseType,trackCount:row.trackCount});
  preference.parentElement.hidden=true;
  try{preference.value=localStorage.getItem('mg-playlist-mode')||'auto';}catch{}
  if(!preference.value)preference.value='auto';
  preference.onchange=()=>{try{localStorage.setItem('mg-playlist-mode',preference.value);}catch{}reset();};
  const action=button(root,'Download file',begin);button(root,'Close',close);
  const status=node('p');status.setAttribute('role','status');const controls=node('div');root.append(status,controls);
  function reset(){preference.parentElement.hidden=format.value!=='playlist';order.parentElement.hidden=format.value==='json';action.textContent=format.value==='playlist'?'Prepare playlist':'Download file';status.textContent='';controls.replaceChildren();}
  format.onchange=order.onchange=reset;
  async function begin(){
    const kind=format.value,reverse=order.value==='reverse';
    if(kind!=='playlist'){
      let source=snap;
      if(kind==='json'){
        action.disabled=true;
        try{const releases=await confirmedReleases(snap.rows.map(albumFor));source={...snap,rows:snap.rows.map((r,i)=>releases[i]?{...r,album:{...r.album,musicBrainzReleaseId:releases[i]}}:r)};}
        catch{/* A disposable metadata cache is optional for offline collection files. */}
        finally{action.disabled=false;}
        if(signal.aborted)return;
      }
      download(filename(snap,kind,reverse),rankedFile(source,kind,reverse),{album:'text/csv',json:'application/json',text:'text/plain'}[kind]);status.textContent='File downloaded.';return;
    }
    const items=[];
    function lock(busy){preference.disabled=format.disabled=order.disabled=action.disabled=busy;}
    function needsReview(item){
      return !item.skipped&&(!item.tracks||(!item.approved&&(preference.value==='review'||(preference.value==='strict'&&item.confidence!=='high'))));
    }
    function renderReview(){
      controls.replaceChildren();
      const included=items.filter(i=>!i.skipped),skipped=items.length-included.length;
      const total=included.reduce((n,i)=>n+(i.tracks?.length||0),0);
      status.textContent='Automatically matched: '+included.filter(i=>i.confidence==='high').length+
        ' · Suggested matches: '+included.filter(i=>i.confidence==='moderate').length+
        ' · Unresolved: '+included.filter(i=>!i.tracks).length+' · Tracks found: '+total+(skipped?' · Skipped: '+skipped:'');
      for(const [label,group] of [
        ['Resolve or confirm',items.filter(needsReview)],
        ['Review suggested matches',included.filter(i=>!needsReview(i)&&i.confidence==='moderate')],
        ['Inspect matched albums',included.filter(i=>!needsReview(i)&&i.confidence==='high')],
        ['Skipped albums',items.filter(i=>i.skipped)]
      ]){
        if(!group.length)continue;
        const section=node('details');section.open=label==='Resolve or confirm';section.append(node('summary',label+' · '+group.length));controls.append(section);
        for(const item of group){
          const row=node('div');section.append(row);row.append(node('p',item.album.title+' — '+item.album.artist+(item.label?' · '+item.label:'')+(item.error?' · '+item.error:'')));
          if(needsReview(item)&&item.tracks)button(row,'Confirm match',()=>change(async()=>Object.assign(item,await confirmEdition(item.album,item,signal),{approved:true})));
          button(row,'Choose a release',()=>change(async()=>{
            item.options=item.options?.length?item.options:await editions(item.album,signal);
            if(!item.options.length)throw Error('No matching editions found.');
            item.editing=true;
          }));
          if(item.editing){
            const list=select(row,'Edition',item.options.map(o=>[o.id,o.label]));
            if(item.options.some(o=>o.id===item.id))list.value=item.id;
            button(row,'Use release',()=>change(async()=>Object.assign(item,await confirmEdition(item.album,item.options.find(o=>o.id===list.value),signal),{approved:true,skipped:false,editing:false})));
          }
          if(!item.skipped)button(row,'Skip this album',()=>{item.skipped=true;renderReview();});
          async function change(fn){
            controls.inert=true;lock(true);item.error='';
            try{await fn();}catch(error){item.error=error.message;}
            finally{controls.inert=false;lock(false);if(!signal.aborted)renderReview();}
          }
        }
      }
      const save=button(controls,skipped?'Download partial playlist CSV':'Download playlist CSV',()=>{
        download(filename(snap,kind,reverse,!!skipped),playlistCSV(included.map(i=>i.tracks)),'text/csv');
        controls.innerHTML='<p>Upload the CSV to <a href="https://soundiiz.com/" target="_blank" rel="noreferrer">Soundiiz</a> or <a href="https://www.tunemymusic.com/transfer/file-to-spotify" target="_blank" rel="noreferrer">TuneMyMusic</a>, choose a destination, then review the matched tracks before creating your playlist. In TuneMyMusic, map title to song name and artist to artist name, then put all songs in one playlist. These independent services set their own account requirements, pricing and limits.</p>';
      });
      save.disabled=!total||items.some(needsReview);
    }
    lock(true);controls.replaceChildren();button(controls,'Cancel export',close);
    try{
      for(const row of ordered(snap,reverse)){
        const album=albumFor(row);
        status.textContent=items.length+' of '+snap.rows.length+' processed · '+album.title;
        try{items.push({album,...await resolveAlbum(album,signal)});}
        catch(error){signal.throwIfAborted();items.push({album,confidence:'low',error:error.message});}
      }
      signal.throwIfAborted();renderReview();
    }catch(error){if(!signal.aborted)status.textContent=error.message;}
    finally{lock(false);}
  }
  format.focus();return ()=>controller.abort();
}
