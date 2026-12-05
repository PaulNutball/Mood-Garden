import {readStore,saveStore,backupStore} from './store.js';
import {makeBackup,unpack,mergeArchive,cleanExtras} from './portability.js';

const el=id=>document.getElementById(id), field=el('backup-file'), status=el('backup-status'), actions=el('restore-actions');
const keys={camera:'mood-garden.camera',cosmos:'mg_v1_universe',garden:'mg_v1_me'};
function extras(){
  return cleanExtras(Object.fromEntries(Object.entries(keys).map(([k,v])=>[k,JSON.parse(localStorage.getItem(v)||'null')])));
}
let staged,sequence=0;
function reset(){sequence++;staged=null;actions.hidden=true;field.value='';}

async function download(single){
  try{
    const state=await backupStore(),c=state.collections.find(c=>c.id===state.active);
    const file=makeBackup(state,single?c.id:null,single?{}:extras());
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));
    link.download='mood-garden-'+(single?(c.year||c.name.replace(/[^\p{L}\d-]+/gu,'-'))+'-albums':'backup-'+new Date().toISOString().slice(0,10))+'.json';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    status.textContent=single?'Collection exported.':'Archive exported.';
  }catch(error){status.textContent='Export failed. '+error.message;}
}
el('export-backup').onclick=()=>download(false);
el('export-collection').onclick=()=>download(true);
field.onchange=async()=>{
  const seq=++sequence;staged=null;actions.hidden=true;
  const file=field.files[0];if(!file)return;
  try{
    const backup=unpack(JSON.parse(await file.text())),current=await readStore();
    if(seq!==sequence)return;
    staged={...backup,revision:current.revision};
    el('restore').hidden=backup.kind==='collection';
    status.textContent=backup.data.collections.length+' collection(s), '+Object.keys(backup.data.albums).length+' album(s). Import as new keeps your existing collections.'+(backup.kind==='archive'?' Replace local archive overwrites all current collections.':'');
    actions.hidden=false;
  }catch(error){if(seq===sequence)status.textContent=error.message;}
};
el('cancel-restore').onclick=()=>{reset();status.textContent='Import cancelled.';};
async function restore(replace){
  if(!staged)return;
  const backup=staged;reset();
  try{
    const current=await readStore();
    if(current.revision!==backup.revision)throw Error('The archive changed. Choose the file again.');
    const data=replace?backup.data:mergeArchive(current,backup.data);
    data.revision=current.revision;
    const changes={};
    if(backup.kind==='archive'){
      const previous=extras();
      if(replace)Object.assign(changes,backup.extras);
      else{
        const ids=new Set(previous.cosmos.map(g=>g.id));
        changes.cosmos=[...previous.cosmos,...backup.extras.cosmos.filter(g=>!ids.has(g.id))];
        if(!previous.garden)changes.garden=backup.extras.garden;
      }
    }
    const old=new Map();
    try{
      for(const [key,value] of Object.entries(changes)){
        const k=keys[key];old.set(k,localStorage.getItem(k));
        if(value==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(value));
      }
      await saveStore(data,{replace});
    }catch(error){for(const [k,v] of old){if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}throw error;}
    status.textContent='Imported your collections, rankings and layouts.';
  }catch(error){status.textContent='Import failed. '+error.message;}
}
el('restore').onclick=()=>restore(true);
el('merge').onclick=()=>restore(false);
