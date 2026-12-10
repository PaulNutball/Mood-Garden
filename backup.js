import {readStore,saveStore,readBackupSnapshot,replaceFromBackup,rawRecovery,downloadRecovery} from './store.js';
import {makeBackup,unpack,mergeArchive,cleanExtras} from './portability.js';

const el=id=>document.getElementById(id), field=el('backup-file'), status=el('backup-status'), actions=el('restore-actions');
const keys={dashboard:'mood-garden.statistics.dashboard',camera:'mood-garden.camera',cosmos:'mg_v1_universe',garden:'mg_v1_me'};
function extras(){
  const entries=Object.entries(keys).map(([k,v])=>{
    const raw=localStorage.getItem(v);
    if(k==='dashboard'){try{return [k,JSON.parse(raw)];}catch{return [k,null];}}
    return [k,JSON.parse(raw||'null')];
  });
  return cleanExtras(Object.fromEntries(entries));
}
let staged,sequence=0;
function reset(){sequence++;staged=null;actions.hidden=true;field.value='';}

async function download(){
  const trigger=el('export-backup');
  trigger.disabled=true;
  status.replaceChildren();
  try{
    const {state,missing}=await readBackupSnapshot();
    const file=makeBackup(state,null,extras());
    function saveFile(){
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));
      link.download='mood-garden-'+(missing.length?'partial-':'')+'backup-'+new Date().toISOString().slice(0,10)+'.json';
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      status.textContent=missing.length?'Partial backup exported. Missing Reflection IDs: '+missing.map(s=>s.id).join(', '):'Archive exported.';
    }
    if(!missing.length){saveFile();return;}
    file.missingReflections=missing;
    status.textContent='Incomplete backup. Missing archived Reflection IDs: '+missing.map(s=>s.id).join(', ')+'. ';
    const acknowledge=document.createElement('button');
    acknowledge.type='button';acknowledge.textContent='Download partial backup';
    acknowledge.onclick=()=>{try{saveFile();}catch(error){status.textContent='Export failed. '+error.message;}};
    status.append(acknowledge);
  }catch(error){status.textContent='Export failed. '+error.message;}
  finally{trigger.disabled=false;}
}
el('export-backup').onclick=download;

field.onchange=async()=>{
  const seq=++sequence;staged=null;actions.hidden=true;
  const file=field.files[0];if(!file)return;
  try{
    const parsed=JSON.parse(await file.text()),backup=unpack(parsed);
    let current;try{current=await readStore();}catch{if(backup.kind!=='archive')throw Error('Choose a full archive backup for recovery.');}
    if(seq!==sequence)return;
    staged={...backup,expected:current?{revision:current.revision,epoch:current.epoch}:null};
    el('merge').hidden=!current;
    el('restore').hidden=backup.kind==='collection';
    status.textContent=(parsed.missingReflections?.length?'Partial backup with '+parsed.missingReflections.length+' missing Reflection record(s). ':'')+backup.data.collections.length+' collection(s), '+Object.keys(backup.data.albums).length+' album(s). Import as new keeps your existing collections.'+(backup.kind==='archive'?' Replace local archive overwrites all current collections.':'');
    actions.hidden=false;
  }catch(error){if(seq===sequence)status.textContent=error.message;}
};
el('cancel-restore').onclick=()=>{reset();status.textContent='Import cancelled.';};
async function restore(replace){
  if(!staged)return;
  const backup=staged;reset();
  try{
    const current=replace?null:await readStore();
    if(!replace&&(current.revision!==backup.expected.revision||current.epoch!==backup.expected.epoch))throw Error('The archive changed. Choose the file again.');
    const data=replace?backup.data:mergeArchive(current,backup.data);
    if(current)data.revision=current.revision;
    const changes={};
    if(backup.kind==='archive'){

      if(replace)Object.assign(changes,backup.extras);
      else{
        const previous=extras();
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
      if(replace)await replaceFromBackup(data,backup.expected,Object.fromEntries(old));
      else await saveStore(data);
    }catch(error){for(const [k,v] of old){if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}throw error;}
    if(replace){location.reload();return;}
    status.textContent='Imported your collections, rankings and layouts.';
  }catch(error){status.textContent='Import failed. '+error.message;}
}
el('restore').onclick=()=>restore(true);
el('merge').onclick=()=>restore(false);

el('recovery-copy').onclick=async()=>{try{downloadRecovery(await rawRecovery());}catch(error){status.textContent='Recovery export failed. '+error.message;}};
