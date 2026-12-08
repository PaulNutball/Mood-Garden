// Browser integration test. Invoke only on an empty, disposable localhost origin.
export async function testRecovery(){
  if(location.hostname!=='127.0.0.1'||(await indexedDB.databases()).length||localStorage.length)throw Error('An empty isolated test origin is required.');
  const {readStore,saveStore,readBackupSnapshot,replaceFromBackup,rawRecovery}=await import('../store.js');
  const {advanceFixture}=await import('../live-reflection.js');
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  async function fails(fn){try{await fn();}catch{return;}throw Error('Expected rejection');}
  const initial=await readStore(),cid=initial.active,ids=initial.orders[cid];
  const d=structuredClone(initial),s={id:'session',live:true,version:4,engine:4,cid,status:'active',mode:'Minimal',method:'Mixed',date:'today',ids,baseline:ids,seeding:ids,events:[],seed:1};
  advanceFixture(s);d.reflections=[s];await saveStore(d);
  const key=id=>'mood-garden.pending-reflection.'+id,entry={id:'first',session:s.id,length:0,choice:'right',slot:s.slot,pair:s.pair};
  localStorage.setItem(key('bad'),'{');localStorage.setItem(key('first'),JSON.stringify(entry));
  const result=await readStore();assert(result.reflections[0].events.length===1&&localStorage.getItem(key('bad'))==='{','mixed replay');
  localStorage.setItem(key('first'),JSON.stringify(entry));
  localStorage.setItem(key('gap'),JSON.stringify({...entry,id:'gap',length:3}));
  assert((await readStore()).revision===result.revision&&localStorage.getItem(key('gap')),'duplicate or gap replay');
  const invalid=structuredClone(result);invalid.orders[cid].push('absent');await fails(()=>saveStore(invalid));
  assert(JSON.stringify((await readStore()).orders)===JSON.stringify(result.orders),'failed save modified ranking');
  const missing=structuredClone(result);missing.reflectionIndex.push({id:'absent',cid});await saveStore(missing);
  assert((await readBackupSnapshot()).missing.length===1,'missing historical record');
  const db=await new Promise(ok=>{const r=indexedDB.open('mood-garden-archive');r.onsuccess=()=>ok(r.result);});
  async function inject(data){await new Promise((ok,no)=>{const tx=db.transaction('archives','readwrite');tx.objectStore('archives').put(data,'personal');tx.oncomplete=ok;tx.onabort=no;});}
  for(const change of [v=>v.orders[cid].push('absent'),v=>v.spatial[cid][ids[0]].x=Infinity,v=>v.reflectionIndex=[{id:'x',cid:'unknown'}]]){
    const v=structuredClone(initial);v.revision=100;change(v);await inject(v);await fails(readStore);
  }
  // Force a real transaction abort after the old archive has been staged.
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,k){if(k==='personal'){this.transaction.abort();return;}return put.call(this,value,k);};
  try{await fails(()=>replaceFromBackup(initial,null));}finally{IDBObjectStore.prototype.put=put;}
  assert((await rawRecovery()).records.find(([k])=>k==='personal')[1].revision===100&&localStorage.getItem(key('gap')),'failed restore');
  await replaceFromBackup(initial,null);const restored=await readStore();
  assert(restored.epoch&&JSON.stringify(restored.orders)===JSON.stringify(initial.orders)&&!localStorage.getItem(key('bad')),'restored');
  assert((await rawRecovery()).records.some(([k,v])=>k.startsWith('recovery:')&&v.current?.revision===100&&v.journal.length===2),'previous bytes');
  localStorage.setItem(key('first'),JSON.stringify(entry));assert((await readStore()).revision===restored.revision,'stale replay');
  return 'Isolated recovery tests passed';
}
