import {filename,ordered,rankedFile} from './collections.js';
import {cachedTracks,confirmedReleases,confirmEdition,editions,playlistCSV} from './playlist.js';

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
  const action=button(root,'Download file',begin);button(root,'Close',close);
  const status=node('p');status.setAttribute('role','status');const controls=node('div');root.append(status,controls);
  function reset(){order.parentElement.hidden=format.value==='json';action.textContent=format.value==='playlist'?'Prepare playlist':'Download file';status.textContent='';controls.replaceChildren();}
  format.onchange=order.onchange=reset;
  function choose(album,options){
    return new Promise((resolve,reject)=>{
      signal.throwIfAborted();
      const abort=()=>reject(signal.reason);
      const done=v=>{signal.removeEventListener('abort',abort);controls.replaceChildren();resolve(v);};
      signal.addEventListener('abort',abort,{once:true});
      controls.replaceChildren();controls.append(node('p',album.artist+' — '+album.title+(album.year?' ('+album.year+')':'')));
      if(options.length){const list=select(controls,'Choose a release',[['','Select an edition'],...options.map(o=>[o.id,o.label])]);const use=button(controls,'Use release',()=>done(list.value));use.disabled=true;list.onchange=()=>use.disabled=!list.value;}
      button(controls,'Retry lookup',()=>done('retry'));button(controls,'Skip this album',()=>done('skip'));button(controls,'Cancel export',close);
    });
  }
  async function begin(){
    const kind=format.value,reverse=order.value==='reverse';
    if(kind!=='playlist'){
      let source=snap;
      if(kind==='json'){
        action.disabled=true;
        try{const releases=await confirmedReleases(snap.rows.map(r=>r.id));source={...snap,rows:snap.rows.map((r,i)=>releases[i]?{...r,album:{...r.album,musicBrainzReleaseId:releases[i]}}:r)};}
        catch{/* A disposable metadata cache is optional for offline collection files. */}
        finally{action.disabled=false;}
        if(signal.aborted)return;
      }
      download(filename(snap,kind,reverse),rankedFile(source,kind,reverse),{album:'text/csv',json:'application/json',text:'text/plain'}[kind]);status.textContent='File downloaded.';return;
    }
    format.disabled=order.disabled=action.disabled=true;controls.replaceChildren();
    const lists=[],skipped=[];let count=0;
    try{
      for(const {album} of ordered(snap,reverse)){
        let tracks=await cachedTracks(album.id);
        if(!tracks&&album.musicBrainzReleaseId){
          try{tracks=await confirmEdition(album,album.musicBrainzReleaseId,signal);}
          catch{signal.throwIfAborted();}
        }
        while(!tracks){
          status.textContent=lists.length+' of '+snap.rows.length+' resolved · '+count+' tracks · Looking up '+album.title;
          let options=[];
          try{options=await editions(album,signal);status.textContent=options.length?'Confirm the track listing to use.':'No matching release found.';}
          catch(error){signal.throwIfAborted();status.textContent=error.message;}
          const chosen=await choose(album,options);
          if(chosen==='skip'){skipped.push(album.title);break;}
          if(chosen==='retry')continue;
          try{tracks=await confirmEdition(album,chosen,signal);}
          catch(error){signal.throwIfAborted();status.textContent=error.message;if(await choose(album,[])==='skip'){skipped.push(album.title);break;}}
        }
        if(tracks){lists.push(tracks);count+=tracks.length;}
        signal.throwIfAborted();
      }
      status.textContent=lists.length+' of '+snap.rows.length+' albums resolved · '+count+' tracks'+(skipped.length?' · Skipped: '+skipped.join(', '):'');
      if(count)button(controls,skipped.length?'Download partial playlist CSV':'Download playlist CSV',()=>{
        download(filename(snap,kind,reverse,skipped.length>0),playlistCSV(lists),'text/csv');
        controls.innerHTML='<p>Upload the CSV to <a href="https://soundiiz.com/" target="_blank" rel="noreferrer">Soundiiz</a> or <a href="https://www.tunemymusic.com/transfer/file-to-spotify" target="_blank" rel="noreferrer">TuneMyMusic</a>, choose a destination, then review the matched tracks before creating your playlist. In TuneMyMusic, map title to song name and artist to artist name, then put all songs in one playlist. These independent services set their own account requirements, pricing and limits.</p>';
      });
    }catch(e){if(!signal.aborted)status.textContent=e.message;}
    finally{format.disabled=order.disabled=action.disabled=false;}
  }
  format.focus();return ()=>controller.abort();
}
