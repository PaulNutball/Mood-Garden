let resultsTable,bracket,schedule,seedBracket,slotOrder,modelFor,applyOrder,forgetModel,proposed;
async function prepareSession(){
  if(slotOrder)return;
  const [results,tree,live,engine]=await Promise.all([import('./results.js'),import('./bracket.js'),import('./live-reflection.js'),import('./reflection-engine.js')]);
  ({resultsTable}=results);({bracket,schedule,seedBracket}=tree);({slotOrder,modelFor,applyOrder,forgetModel}=live);({proposed}=engine);
}
function matchesSaved(d,s){const ids=s.lastApplied||s.baseline;return ids.length===d.orders[s.cid].length&&ids.every((id,i)=>id===d.orders[s.cid][i]);}

import {readStore,saveStore,watchStore,persistDecision,archivedReflection} from './store.js';
import {matchesCollection} from './collection-search.js';

const el=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
let state=await readStore(), cid=new URLSearchParams(location.search).get('collection')||localStorage.getItem('reflection.collection')||state.active,busy=false;
let setupMethod=localStorage.getItem('reflection.method')||'Nearby Rankings',viewing=null;
const viewPreference=()=>localStorage.getItem('reflection.mode')||'Minimal';
let previousPositions=new Map();
let camera={x:0,y:0,z:1},review=false;
const session=()=>state.reflections?.find(s=>s.cid===cid&&s.status==='active'&&s.id===viewing);
const album=id=>state.albums[id]||{title:id,artist:''};
const options=(items,current)=>items.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const cover=(id,cls='')=>album(id).image?'<img loading="lazy" class="'+cls+'" src="'+esc(album(id).image)+'" alt="">':'<span class="placeholder '+cls+'"></span>';
const name=id=>esc(album(id).title);
const methods=['Nearby Rankings','Mixed','Current Ranking','Random','Musical similarity','Adaptive'], modes=['Minimal','Organic Universe','Bracket'];
async function change(fn){
  if(busy)return;busy=true;
  try{await prepareSession();const draft=structuredClone(state);draft.reflections??=[];const active=draft.reflections.find(s=>s.cid===cid&&s.status==='active');

    if(viewing&&viewing!==active?.id)throw Error('This Reflection ended in another tab. Start a fresh session.');
    fn(draft,active);state=await saveStore(draft,{live:true});el('message').textContent='';}
  catch(e){state=await readStore();el('message').textContent=e.name==='VersionError'?'Your archive changed in another tab. Please retry.':e.message;}
  finally{busy=false;render();}
}
function collectionPrior(d,cid){
  if(d.reflectionIndex?.some(r=>r.cid===cid&&['accepted','finished'].includes(r.status)))return 'reflected';
  const history=d.history?.[cid]?.undo||[];
  if(history.some(h=>h.ids.length===d.orders[cid].length&&h.ids.some((id,i)=>id!==d.orders[cid][i])&&h.ids.every(id=>d.orders[cid].includes(id))))return 'established';
  if(history.length&&history.every(h=>h.ids.every((id,i)=>id===d.orders[cid][i]))&&!history[0].ids.length)return 'import';
  return 'established';
}
function setup(){
  const ids=state.orders[cid];
  el('app').innerHTML='<div class="controls"><label>Initial pairings <select id="method">'+options(methods,setupMethod)+'</select></label><label>Presentation <select id="setup-mode">'+options(modes,viewPreference())+'</select></label></div><details><summary>Choose albums · '+ids.length+'</summary><label>From rank <input type="number" id="from" min="1" value="1"></label><label>Through <input type="number" id="to" value="'+ids.length+'"></label><input id="filter" placeholder="Title, artist, year or genre"><button id="choose">Select matches</button><div class="scope"></div></details><button id="start">Begin reflection</button>';
  const scope=el('app').querySelector('.scope');
  scope.closest('details').ontoggle=()=>{if(!scope.childElementCount&&scope.closest('details').open)scope.innerHTML=ids.map((id,i)=>'<label><input type="checkbox" checked value="'+esc(id)+'"> '+(i+1)+' · '+name(id)+'</label>').join('');};
  el('method').onchange=()=>localStorage.setItem('reflection.method',setupMethod=el('method').value);
  el('setup-mode').onchange=()=>localStorage.setItem('reflection.mode',el('setup-mode').value);
  const paused=state.reflections?.find(r=>r.cid===cid&&r.status==='active');
  if(paused&&matchesSaved(state,paused)){
    const b=document.createElement('button');b.textContent='Resume previous Reflection';b.id='resume';el('app').append(b);
    b.onclick=()=>change((d,s)=>{s.live=true;s.seeding??=[...s.ids];s.engine=s.version=4;applyOrder(d,s,slotOrder(s));viewing=s.id;review=false;});
  }else if(paused)el('message').textContent='The collection has changed. Begin a new Reflection to use its current ranking.';
  el('choose').onclick=()=>document.querySelectorAll('.scope input').forEach((box,i)=>{box.checked=i+1>=Number(el('from').value)&&i+1<=Number(el('to').value)&&matchesCollection(album(box.value),el('filter').value);});
  el('start').onclick=()=>{
    const picked=scope.childElementCount?[...scope.querySelectorAll('input:checked')].map(b=>b.value):[...ids];
    if(picked.length<2){el('message').textContent='Choose at least two albums.';return;}
    change((d,old)=>{if(old)old.status=old.live?'finished':'discarded';const s={live:true,version:4,engine:4,prior:collectionPrior(d,cid),id:crypto.randomUUID(),cid,date:new Date().toISOString(),baseline:[...ids],ids:picked,events:[],method:el('method').value,mode:el('setup-mode').value,seed:Math.random()*10000,status:'active'};s.seeding=seedBracket(s,d.albums);const first=schedule(s);s.slot=first.slot;s.pair=first.pair;d.reflections.push(s);viewing=s.id;review=false;});
  };
}
const response={left:'Preferred the first album',right:'Preferred the second album',same:'Same-Same but Different',skip:'Skipped'};
async function decide(choice){
  const s=session();if(!s||busy||s.settled)return;busy=true;
  const entry={id:crypto.randomUUID(),session:s.id,pair:s.pair,slot:s.slot,length:s.events.length,choice,note:el('note')?.value||''};
  el('message').textContent='Saving comparison…';
  try{state=await persistDecision(entry);el('message').textContent='';}
  catch(error){state=await readStore();el('message').textContent=error.message;}
  finally{busy=false;render();}
}
function endSession(restore=false){
  change((d,s)=>{if(!s||s.id!==viewing)return;
    if(restore)applyOrder(d,s,s.baseline);
    s.status=restore?'restored':'finished';viewing=null;review=false;forgetModel?.();
  });
}
function explore(s){
  const controls='<div class="controls"><label>View <select id="mode">'+options(modes,s.mode)+'</select></label><button id="undo" '+(!s.events.length?'disabled':'')+'>Undo</button><button id="finish">Review changes</button></div>';
  const card=(id,side)=>'<button class="cover" data-choice="'+side+'">'+cover(id)+'<strong>'+name(id)+'</strong><small>'+esc([album(id).artist,album(id).year].filter(Boolean).join(' · '))+'</small></button>';
  const model=modelFor(s), cycles=model.graph?.groups.filter(g=>g.length>1).length||0;
  el('app').innerHTML=controls+'<div id="visual"></div><h2>Which do you prefer?</h2><div class="pair">'+card(s.pair[0],'left')+card(s.pair[1],'right')+'</div><div class="options"><button data-choice="same">Same-Same but Different</button><button data-choice="skip">Skip pairing</button></div><label>Private note<br><textarea id="note" maxlength="2000" rows="2"></textarea></label><p>'+s.events.length+' pairings recorded · '+new Set(s.events.flatMap(e=>e.pair)).size+' of '+s.ids.length+' albums explored'+' · '+s.events.filter(e=>['left','right'].includes(e.choice)).length+' decisive · '+cycles+' contradictory groups'+'</p>';
  for(const [i,id] of s.pair.entries()){
    const preview=album(id).preview;
    if(typeof preview==='string'&&/^https:\/\//.test(preview)){
      const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=preview;audio.setAttribute('aria-label','Preview '+album(id).title);
      audio.onplay=()=>document.querySelectorAll('audio').forEach(other=>{if(other!==audio)other.pause();});
      const card=document.querySelectorAll('.cover')[i],wrapper=document.createElement('div');card.replaceWith(wrapper);wrapper.append(card,audio);
    }
  }
  document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>decide(b.dataset.choice));
  el('mode').onchange=()=>change((d,s)=>{s.mode=el('mode').value;localStorage.setItem('reflection.mode',s.mode);});

  el('undo').onclick=()=>change((d,s)=>{const prior=s.events.pop();s.pair=prior.pair;s.slot=prior.slot;delete s.settled;delete s.adjustments;delete s.refined;s.calculationId=crypto.randomUUID();applyOrder(d,s,slotOrder(s));});
  el('finish').onclick=()=>{review=true;render();};
  if(s.version>=2){
    const tree=model,game=tree.games.find(g=>g.slot===s.slot);
    el('visual').before(Object.assign(document.createElement('small'),{textContent:(game?game.path+' · Stage '+game.stage:'Refinement')}));
    if(s.mode==='Bracket')el('visual').innerHTML=['Primary path','Rediscovery path','Final reflection'].map(path=>'<details open><summary>'+path+'</summary><div class="trail">'+tree.games.filter(g=>g.path===path).map(g=>'<article><small>Stage '+g.stage+(g.event?' · Recorded':g.deferred?' · Deferred':g.slot===s.slot?' · Current':'')+'</small>'+g.pair.map(id=>'<div>'+(id?cover(id)+' '+name(id):id===null?'Bye':'Awaiting placement')+'</div>').join('')+'</article>').join('')+'</div></details>').join('');
  }
  if(s.mode==='Bracket'&&s.version===1){
    el('visual').innerHTML='<div class="trail">'+[...s.events,{pair:s.pair}].map((e,i)=>'<article><small>'+(e.choice?'Pairing '+(i+1):'Current pairing')+'</small><div>'+e.pair.map(id=>'<div class="path-album" data-album="'+esc(id)+'">'+cover(id)+' '+name(id)+'</div>').join('')+'</div>'+esc(response[e.choice])+'</article>').join(' ─ ')+'</div>';
    const trail=document.querySelector('.trail');
    const lines=document.createElementNS('http://www.w3.org/2000/svg','svg');
    lines.setAttribute('aria-hidden','true');lines.style.width=trail.scrollWidth+'px';lines.style.height=trail.clientHeight+'px';trail.prepend(lines);
    const origin=trail.getBoundingClientRect(),last=new Map();
    for(const entry of trail.querySelectorAll('.path-album')){
      const r=entry.getBoundingClientRect(),y=r.top+r.height/2-origin.top,old=last.get(entry.dataset.album);
      if(old){const path=document.createElementNS(lines.namespaceURI,'path'),x=r.left-origin.left;
        path.setAttribute('d','M '+old.x+' '+old.y+' C '+(old.x+14)+' '+old.y+' '+(x-14)+' '+y+' '+x+' '+y);lines.append(path);}
      last.set(entry.dataset.album,{x:r.right-origin.left,y});
    }
    trail.scrollLeft=trail.scrollWidth;
  }
  if(s.mode==='Organic Universe')spatial(s,model.order);
  if(s.settled){
    for(const item of el('app').querySelectorAll('h2,.pair,.options,label:has(#note)'))item.hidden=true;
    const message=document.createElement('p');message.textContent='No further pairing is suggested. Review the ranking or choose a previous pairing to revisit.';
    el('app').append(message);
  }

}
function spatial(s,order){
  el('visual').innerHTML='<div class="map" tabindex="0" aria-label="Emerging album positions. Arrow keys pan, plus and minus zoom."><div class="world">'+order.map((id,i)=>'<span title="'+esc(album(id).title)+'" class="tile '+(s.pair.includes(id)?'current':'')+'" style="top:'+i*15+'px;left:'+(Math.sin(i*1.8)*90+120)+'px">'+(album(id).image?'<img loading="lazy" class="tile" src="'+esc(album(id).image)+'" alt="'+name(id)+'">':name(id))+'</span>').join('')+'</div></div>';
  const map=document.querySelector('.map'),world=map.firstChild;
  [...world.children].forEach((tile,i)=>{
    const id=order[i],x=parseFloat(tile.style.left),y=parseFloat(tile.style.top),previous=previousPositions.get(id);
    if(previous&&!matchMedia('(prefers-reduced-motion: reduce)').matches)tile.animate([{transform:'translate('+(previous.x-x)+'px,'+(previous.y-y)+'px)'},{transform:'none'}],{duration:320});
    previousPositions.set(id,{x,y});
  });
  const draw=()=>world.style.transform='translate('+camera.x+'px,'+camera.y+'px) scale('+camera.z+')';
  const zoom=(factor,x,y)=>{const z=Math.max(.1,Math.min(4,camera.z*factor));camera.x=x-(x-camera.x)*z/camera.z;camera.y=y-(y-camera.y)*z/camera.z;camera.z=z;};
  map.onwheel=e=>{e.preventDefault();if(e.ctrlKey||e.metaKey){const r=map.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.01),e.clientX-r.left,e.clientY-r.top);}else{camera.x-=e.deltaX;camera.y-=e.deltaY;}draw();};
  map.onpointerdown=e=>map.setPointerCapture(e.pointerId);
  map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId)){camera.x+=e.movementX;camera.y+=e.movementY;draw();}};
  map.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-'].includes(e.key))return;e.preventDefault();e.stopPropagation();camera.x+=({ArrowLeft:35,ArrowRight:-35}[e.key]||0);camera.y+=({ArrowUp:35,ArrowDown:-35}[e.key]||0);if('+-'.includes(e.key))zoom(e.key==='+'?1.2:1/1.2,map.clientWidth/2,map.clientHeight/2);draw();};draw();
}
function summary(s){
  const order=state.orders[cid], preferences=modelFor(s),pos=new Map(order.map((id,i)=>[id,i]));
  const uncertain=[...preferences.seen.values()].filter(e=>e.choice==='same'||e.choice==='skip'||(e.choice==='left')!==(pos.get(e.pair[0])<pos.get(e.pair[1])));
  if(s.version>=2)for(const g of preferences.games.filter(g=>g.deferred&&!g.event)){
    if(!uncertain.some(e=>e.slot===g.slot))uncertain.push(s.events.findLast(e=>e.slot===g.slot));
  }
  if(preferences.graph)for(const record of preferences.graph.pairs.values()){
    const [a,b]=record.pair;
    if(preferences.graph.group.get(a)===preferences.graph.group.get(b)&&!uncertain.some(e=>e.pair.includes(a)&&e.pair.includes(b)))uncertain.push(record.events.at(-1));
  }
  const conflict=!matchesSaved(state,s);
  el('app').innerHTML='<h2>Emerging ranking</h2><div id="result-table"></div><details open><summary>Revisit pairings</summary>'+uncertain.map((e,i)=>'<button data-revisit="'+i+'">'+e.pair.map(name).join(' · ')+' · '+response[e.choice]+'</button>').join('')+'<button id="explore">Explore an uncertain placement</button></details><div class="controls"><button id="complete">Finish Reflection</button><button id="continue">Continue reflecting</button></div>'+(conflict?'<p>The accepted collection changed during this session. Start a new session to apply a ranking to the edited collection.</p>':'');
  resultsTable(el('result-table'),{s,order,model:preferences,album,move:(id,target,offset)=>{
    const slots=order.map((id,i)=>s.ids.includes(id)?i:-1).filter(i=>i>=0),arr=slots.map(i=>order[i]),from=arr.indexOf(id);
    const to=offset?from+offset:slots.indexOf(target);
    if(to<0||to>=arr.length){el('message').textContent='Choose a participating album’s rank.';return;}
    if(to===from)return;
    change((d,s)=>{(s.adjustments??=[]).push([...arr]);arr.splice(to,0,...arr.splice(from,1));s.refined=arr;applyOrder(d,s,slotOrder(s));});
  },undo:()=>change((d,s)=>{s.refined=s.adjustments.pop();applyOrder(d,s,slotOrder(s));})});
  document.querySelectorAll('[data-revisit]').forEach(b=>b.onclick=()=>change((d,s)=>{const event=uncertain[Number(b.dataset.revisit)];delete s.settled;s.pair=event.pair;s.slot=s.version>=2?bracket(s).games.find(g=>g.deferred&&!g.event&&g.pair.every(id=>event.pair.includes(id)))?.slot:null;review=false;}));
  const previous=document.createElement('details');previous.innerHTML='<summary>Comparison history · revisit a pairing</summary>';
  const records=[...preferences.seen.values()];
  records.forEach(e=>{const b=document.createElement('button');b.textContent=e.pair.map(id=>album(id).title).join(' / ');b.onclick=()=>change((d,s)=>{s.pair=e.pair;s.slot=bracket(s).games.find(g=>!g.event&&g.pair.every(id=>e.pair.includes(id)))?.slot??null;delete s.settled;review=false;});previous.append(b);});el('app').append(previous);
  el('continue').onclick=el('explore').onclick=()=>{review=false;render();};
  el('complete').onclick=()=>endSession();
}
function render(){
  const c=state.collections.find(c=>c.id===cid);if(!c){cid=state.active;return render();}
  el('collection').textContent=c.name;
  document.querySelector('a[href^="universe.html"]').href='universe.html?collection='+encodeURIComponent(cid);
  const s=session();if(!s)setup();else if(review)summary(s);else explore(s);
  if(s){
    const tools=document.createElement('div');tools.className='controls';tools.innerHTML='<button id="fresh">Start fresh</button><details><summary>Restore pre-session ranking</summary><p>Restore the order from the beginning of this Reflection and end the session?</p><button id="restore-session">Confirm restore</button></details>';
    el('app').prepend(tools);el('fresh').onclick=()=>endSession();el('restore-session').disabled=!matchesSaved(state,s);el('restore-session').onclick=()=>endSession(true);
  }
  const picker=document.createElement('label');picker.textContent='Choose collection ';
  const select=document.createElement('select');select.id='choose-collection';
  for(const c of state.collections)select.add(new Option(c.name+' · '+state.orders[c.id].length+' albums',c.id,false,c.id===cid));
  picker.append(select);
  if(!s)el('app').querySelector('details').before(picker);else el('app').prepend(picker);
  select.onchange=()=>{if(busy)return;setupMethod=el('method')?.value||setupMethod;viewing=null;forgetModel?.();cid=select.value;localStorage.setItem('reflection.collection',cid);history.replaceState(null,'','?collection='+encodeURIComponent(cid));review=false;previousPositions.clear();render();};
  if(el('archive').open)archiveList();
}
function archiveList(){
  const root=el('history');root.replaceChildren();
  for(const item of (state.reflectionIndex||[]).filter(r=>r.cid===cid).reverse()){
    const details=document.createElement('details'),label=document.createElement('summary');
    label.textContent=item.date.slice(0,10)+' · '+item.count+' comparisons · '+item.status;details.append(label);root.append(details);
    details.ontoggle=async()=>{if(!details.open||details.children.length>1)return;
      await prepareSession();const s=await archivedReflection(item.id);if(!s||!details.isConnected)return;
      const p=document.createElement('p');p.textContent='Session ranking · '+(s.lastApplied||proposed(s)).map(id=>album(id).title).join(', ');details.append(p);
      for(const e of s.events){const line=document.createElement('div');line.textContent=e.pair.map(id=>album(id).title).join(' / ')+' · '+response[e.choice]+' '+e.note;details.append(line);}
      const exp=document.createElement('button');exp.textContent='Export session';exp.onclick=async()=>{const {makeBackup}=await import('./portability.js');const file=makeBackup({...state,reflections:[s]},s.cid);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}));a.download='reflection-'+s.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
      const del=document.createElement('button');del.textContent='Delete session…';del.onclick=()=>{del.textContent='Confirm delete session';del.onclick=()=>change(d=>{d.reflectionIndex=d.reflectionIndex.filter(r=>r.id!==s.id);});};details.append(exp,del);
    };
  }
  if(!root.childElementCount)root.textContent='No previous Reflections.';
}
el('archive').ontoggle=()=>{if(el('archive').open)archiveList();else el('history').replaceChildren();};
window.addEventListener('pageshow',e=>{if(e.persisted){viewing=null;review=false;forgetModel?.();readStore().then(next=>{state=next;render();});}});
document.onkeydown=e=>{if(session()?.settled||!session()||review||busy||e.repeat||e.target.closest('input,select,textarea,button,[contenteditable]'))return;const choice={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'same'}[e.key];if(choice){e.preventDefault();decide(choice);}};
watchStore(next=>{if(!busy&&next.revision!==state.revision){state=next;render();}});render();

requestAnimationFrame(()=>import('./register.js'));
