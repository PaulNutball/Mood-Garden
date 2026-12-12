import {cleanOverlaps} from './universe-layout.js';
import {sceneView,hideScene,clearScene} from './reflection-scene.js';
let advanceFixture,resultsTable,bracket,schedule,seedBracket,slotOrder,modelFor,applyOrder,forgetModel,proposed;
async function prepareSession(){
  if(slotOrder)return;
  const [results,tree,live,engine]=await Promise.all([import('./results.js'),import('./bracket.js'),import('./live-reflection.js'),import('./reflection-engine.js')]);
  ({resultsTable}=results);({bracket,schedule,seedBracket}=tree);({advanceFixture,slotOrder,modelFor,applyOrder,forgetModel}=live);({proposed}=engine);
}
function matchesSaved(d,s){const ids=s.lastApplied||s.baseline;return ids.length===d.orders[s.cid].length&&ids.every((id,i)=>id===d.orders[s.cid][i]);}

import {readStore,saveStore,watchStore,persistDecision,archivedReflection} from './store.js';
import {matchesCollection} from './collection-search.js';

const el=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
async function startReflection(){
let state=await readStore(), cid=new URLSearchParams(location.search).get('collection')||localStorage.getItem('reflection.collection')||state.active,busy=false;
let setupMethod=localStorage.getItem('reflection.method')||'Nearby Rankings',viewing=null;
const viewPreference=()=>localStorage.getItem('reflection.mode')||'Minimal';
let awaitingNext=false,auto=localStorage.getItem('reflection.auto')!=='off';
let review=false,completedBracket=false,past=null,frame;
const sidebarObserver=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(sizeSidebarArt);});
function sizeSidebarArt(){
  const side=el('session-sidebar'),images=side.querySelectorAll('.comparison:not([hidden]) .cover :is(img,.placeholder)');
  if(images.length!==2)return;
  const sideBox=side.getBoundingClientRect(),bottom=side.querySelector('.comparison .options').getBoundingClientRect().bottom+side.scrollTop;
  const height=images[0].getBoundingClientRect().height;
  const size=Math.floor(Math.max(112,Math.min(images[0].parentElement.clientWidth-6,height+(sideBox.bottom-bottom-10)/2)));
  side.style.setProperty('--art-size',size+'px');
}

const session=()=>state.reflections?.find(s=>s.cid===cid&&s.status==='active'&&s.id===viewing);
const album=id=>state.albums[id]||{title:id,artist:''};
const options=(items,current)=>items.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const cover=(id,cls='')=>album(id).image?'<img decoding="async" class="'+cls+'" src="'+esc(album(id).image)+'" alt="">':'<span class="placeholder '+cls+'"></span>';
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
function showSelection(ids){
  const preview=el('session-intro');
  const sleeves=preview.querySelector('.sleeves');
  const covers=ids.slice(0,3);
  sleeves.replaceChildren();
  for(const id of covers){
    const record=album(id);
    const tile=document.createElement('span');
    tile.className='intro-record';
    tile.textContent=record.title;
    if(record.image){
      const image=new Image();
      image.alt='';
      image.onerror=()=>image.remove();
      image.src=record.image;
      tile.append(image);
    }
    sleeves.append(tile);
  }
  sleeves.hidden=!covers.length;
  el('intro-count').textContent=ids.length+' '+(ids.length===1?'album':'albums')+' selected';
  el('intro-title').textContent=el('collection').textContent;
  el('intro-guide').textContent=ids.length<2
    ? 'Select at least two albums to compare.'
    : 'Choose between two albums at a time. Your ranking updates as you go.';
}
function setup(){
  const ids=state.orders[cid];
  el('app').innerHTML='<div class="controls"><label>Initial pairings <select id="method">'+options(methods,setupMethod)+'</select></label><label>Presentation <select id="setup-mode">'+options(modes,viewPreference())+'</select></label></div><details><summary>Choose albums · '+ids.length+'</summary><label>From rank <input type="number" id="from" min="1" value="1"></label><label>Through <input type="number" id="to" value="'+ids.length+'"></label><input id="filter" placeholder="Title, artist, year or genre"><button id="choose">Select matches</button><div class="scope"></div></details><button id="start">Begin reflection</button>';
  showSelection(ids);
  el('filter').setAttribute('aria-label','Filter albums by title, artist, year or genre');
  const scope=el('app').querySelector('.scope');
  scope.closest('details').ontoggle=()=>{if(!scope.childElementCount&&scope.closest('details').open)scope.innerHTML=ids.map((id,i)=>'<label><input type="checkbox" checked value="'+esc(id)+'"> '+(i+1)+' · '+name(id)+'</label>').join('');};
  const count=()=>{
    const picked=[...scope.querySelectorAll('input:checked')].map(box=>box.value);
    scope.closest('details').querySelector('summary').textContent='Choose albums · '+picked.length+' selected';
    showSelection(picked);
  };
  scope.onchange=count;
  el('method').onchange=()=>localStorage.setItem('reflection.method',setupMethod=el('method').value);
  el('setup-mode').onchange=()=>localStorage.setItem('reflection.mode',el('setup-mode').value);
  const paused=state.reflections?.find(r=>r.cid===cid&&r.status==='active');
  if(paused&&matchesSaved(state,paused)){
    const b=document.createElement('button');b.textContent=paused.completed?'View Reflection Results':'Resume previous Reflection';b.id='resume';el('app').append(b);
    b.onclick=()=>change((d,s)=>{s.live=true;s.seeding??=[...s.ids];s.engine=s.version=4;const model=modelFor(s);if(!model.games.some(g=>g.slot===s.slot&&!g.event&&g.pair.every(id=>id&&s.pair.includes(id))))advanceFixture(s,model);completedBracket=false;applyOrder(d,s,slotOrder(s));viewing=s.id;completedBracket=false;review=false;awaitingNext=false;});
  }else if(paused)el('message').textContent='The collection has changed. Begin a new Reflection to use its current ranking.';
  el('choose').onclick=()=>{document.querySelectorAll('.scope input').forEach((box,i)=>{box.checked=i+1>=Number(el('from').value)&&i+1<=Number(el('to').value)&&matchesCollection(album(box.value),el('filter').value);});count();};
  el('start').onclick=()=>{
    const picked=scope.childElementCount?[...scope.querySelectorAll('input:checked')].map(b=>b.value):[...ids];
    if(picked.length<2){el('message').textContent='Choose at least two albums.';return;}
    change((d,old)=>{if(old)old.status=old.live?'finished':'discarded';const s={live:true,version:4,engine:4,prior:collectionPrior(d,cid),id:crypto.randomUUID(),cid,date:new Date().toISOString(),baseline:[...ids],ids:picked,events:[],method:el('method').value,mode:el('setup-mode').value,seed:Math.random()*10000,status:'active'};s.seeding=seedBracket(s,d.albums);const first=schedule(s);s.slot=first.slot;s.pair=first.pair;d.reflections.push(s);viewing=s.id;completedBracket=false;review=false;awaitingNext=false;});
  };
}
const warmed=new Set();
const response={left:'Preferred the first album',right:'Preferred the second album',same:'Same-Same but Different',skip:'Skipped'};
async function decide(choice){
  const s=session();if(!s||busy||s.settled||awaitingNext)return;busy=true;
  const entry={id:crypto.randomUUID(),epoch:state.epoch,session:s.id,pair:s.pair,slot:s.slot,length:s.events.length,choice};
  document.querySelector('[data-choice="'+choice+'"]')?.classList.add('recording');
  const saving=setTimeout(()=>{el('message').textContent='Saving comparison…';},180);
  try{state=await persistDecision(entry);awaitingNext=awaitingNext||!auto;el('message').textContent='';}
  catch(error){el('message').textContent=error.message;try{state=await readStore();}catch{el('message').textContent='Local save interrupted. Reopen Reflection to retry recovery.';}}
  finally{clearTimeout(saving);busy=false;render();}
}
function endSession(restore=false){
  change((d,s)=>{if(!s||s.id!==viewing)return;
    if(restore)applyOrder(d,s,s.baseline);
    s.status=restore?'restored':'finished';viewing=null;review=false;awaitingNext=false;clearScene();forgetModel?.();
  });
}
function undoComparison(){change((d,s)=>{const prior=s.events.pop();delete s.recommendedSlot;awaitingNext=false;s.pair=prior.pair;s.slot=prior.slot;delete s.settled;delete s.completed;completedBracket=false;review=false;delete s.adjustments;delete s.refined;s.calculationId=crypto.randomUUID();applyOrder(d,s,slotOrder(s));});}
function explore(s){
  const recorded=awaitingNext?s.events.at(-1):null;
  const pair=recorded?.pair||s.pair;
  const controls='<div class="controls session-bar"><button id="session-options" aria-expanded="false">Options</button><label>View <select id="mode">'+options(modes,s.mode)+'</select></label><button id="undo" '+(!s.events.length?'disabled':'')+'>Undo</button><button id="finish">Review changes</button><label><input type="checkbox" id="auto"> Auto-advance</label><button id="next" hidden>Next comparison</button></div>';
  const card=(id,side)=>'<button class="cover" data-choice="'+side+'">'+cover(id)+'<strong>'+name(id)+'</strong><small>'+esc([album(id).artist,album(id).year].filter(Boolean).join(' · '))+'</small></button>';
  const model=modelFor(s), cycles=model.graph?.groups.filter(g=>g.length>1).length||0;
  const explored=new Set(s.events.flatMap(event=>event.pair)).size;
  el('app').innerHTML=controls+'<div class="comparison"><h2>Which do you prefer?</h2><div class="pair">'+card(pair[0],'left')+card(pair[1],'right')+'</div><div class="options"><button data-choice="same">Same-Same but Different</button><button data-choice="skip">Skip pairing</button></div><p>'+s.events.length+' pairings recorded · ' +explored+' of '+s.ids.length+' albums explored'+' · '+s.events.filter(e=>['left','right'].includes(e.choice)).length+' decisive · '+cycles+' contradictory groups'+'</p></div>';
  const foreground=el('app').querySelector('.comparison');
  const progress=foreground.lastElementChild;progress.className='session-progress';
  const meter=document.createElement('progress');
  meter.max=s.ids.length;
  meter.value=explored;
  meter.setAttribute('aria-label','Albums explored');
  progress.prepend(meter);
  el('app').insertBefore(progress,el('app').firstChild);
  if(s.mode==='Minimal')el('presentation').append(foreground);
  for(const [i,id] of pair.entries()){
    const preview=album(id).preview;
    if(typeof preview==='string'&&/^https:\/\//.test(preview)){
      const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=preview;audio.setAttribute('aria-label','Preview '+album(id).title);
      audio.onplay=()=>document.querySelectorAll('audio').forEach(other=>{if(other!==audio)other.pause();});
      const card=document.querySelectorAll('.cover')[i],wrapper=document.createElement('div');card.replaceWith(wrapper);wrapper.append(card,audio);
    }
  }
  document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>decide(b.dataset.choice));
  el('mode').onchange=()=>change((d,s)=>{s.mode=el('mode').value;localStorage.setItem('reflection.mode',s.mode);});

  el('undo').onclick=undoComparison;
  el('finish').onclick=()=>{review=true;render();};
  const toggle=el('session-options');
  toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
  el('auto').checked=auto;el('auto').onchange=e=>{auto=e.target.checked;localStorage.setItem('reflection.auto',auto?'on':'off');};
  const upcoming=model.games.find(g=>g.slot!==s.slot&&!g.event&&!g.deferred&&g.pair.every(Boolean));
  if(upcoming&&!s.settled)for(const id of upcoming.pair){
    const url=album(id).image;if(url&&!warmed.has(url)){warmed.add(url);const image=new Image();image.src=url;}
  }
  const spatial=s.mode!=='Minimal';
  el('next').hidden=!awaitingNext||s.settled;
  el('next').onclick=()=>{awaitingNext=false;render();};
  foreground.hidden=Boolean(s.settled);
  if(recorded){
    foreground.querySelector('h2').textContent='Comparison recorded';
    foreground.querySelectorAll('[data-choice]').forEach(button=>button.disabled=true);

  }
  if(spatial){
    const scene=sceneView(),toolbar=document.createElement('div');
    toolbar.className='camera-tools';
    toolbar.innerHTML='<button id="zoom-out" aria-label="Zoom out">−</button><button id="zoom-in" aria-label="Zoom in">+</button><button id="fit-scene">Fit to screen</button>';
    if(s.mode==='Bracket'){
      const focus=document.createElement('button');focus.textContent='Focus current matchup';focus.id='focus-current';focus.disabled=s.settled||!(recorded?.slot||s.slot);focus.onclick=scene.focus;toolbar.append(focus);
    }
    if(s.mode==='Organic Universe'){
      const clean=document.createElement('button'),undo=document.createElement('button');
      clean.textContent='Clean Up';undo.textContent='Undo Clean Up';undo.disabled=!s.cleanupUndo?.length;
      clean.onclick=()=>change((d,active)=>{const changes=cleanOverlaps(d.spatial[cid],d.orders[cid]);if(changes.length)active.cleanupUndo=changes;});
      undo.onclick=()=>change((d,active)=>{const points=d.spatial[cid];
        if(!active.cleanupUndo.every(c=>points[c.id]?.x===c.after))throw Error('The layout has since been edited. Your newer positions were preserved.');
        for(const c of active.cleanupUndo)points[c.id].x=c.before;delete active.cleanupUndo;
      });
      toolbar.append(clean,undo);
    }
    mountScene(toolbar,scene);
    scene.update(recorded&&!s.settled?{...s,pair:s.mode==='Organic Universe'?[]:pair,slot:recorded.slot}:s,state,model,slot=>{
      const g=model.games.find(g=>g.slot===slot);
      if(!g||g.event||!g.pair.every(Boolean)||busy)return;
      change((d,active)=>{const current=modelFor(active).games.find(game=>game.slot===slot);
        if(!current||current.event||!current.pair.every(Boolean))throw Error('Pairing changed. Choose an available comparison.');
        active.recommendedSlot??=active.slot;active.pair=[...current.pair];active.slot=slot;delete active.settled;awaitingNext=false;
      });
    });
    el('fit-scene').onclick=scene.fit;el('zoom-in').onclick=()=>scene.zoom(1.25);el('zoom-out').onclick=()=>scene.zoom(.8);
  }else hideScene();
  if(s.settled){
    const pending=document.createElement('div');pending.innerHTML='<p>Deferred pairings remain. Choose one to continue, or review your ranking to finish early.</p>';
    for(const game of model.games.filter(g=>!g.event&&g.pair.every(Boolean))){
      const button=document.createElement('button');button.textContent=game.pair.map(id=>album(id).title).join(' / ');
      button.onclick=()=>change((d,active)=>{active.slot=game.slot;active.pair=[...game.pair];active.settled=false;awaitingNext=false;});pending.append(button);
    }
    el('app').append(pending);
  }

}
function mountScene(toolbar,scene){
  const panel=el('presentation');
  if(scene.root.parentNode===panel){panel.firstElementChild.replaceWith(toolbar);}
  else panel.replaceChildren(toolbar,scene.root);
}
function completed(s){
  const model=modelFor(s),events=s.events,total=choice=>events.filter(e=>e.choice===choice).length;
  el('app').innerHTML='<h2>Reflection complete</h2><p>Collection ranking saved.</p><p>'+s.ids.length+' participating · '+new Set(events.flatMap(e=>e.pair)).size+' explored</p><p>'+events.length+' comparisons · '+(total('left')+total('right'))+' decisive · '+total('same')+' same-same · '+total('skip')+' skipped</p><div class="controls"><button id="inspect-final"></button><a href="./index.html?collection='+encodeURIComponent(s.cid)+'">View Rankings</a><button id="undo">Undo final comparison</button></div>';
  el('inspect-final').textContent=completedBracket?'Return to Results':'View Completed Bracket';
  el('inspect-final').onclick=()=>{completedBracket=!completedBracket;render();};
  el('undo').hidden=Boolean(past);el('undo').onclick=undoComparison;
  if(completedBracket){
    const scene=sceneView(),toolbar=document.createElement('div');toolbar.className='camera-tools';
    for(const [label,action] of [['Zoom out',()=>scene.zoom(.8)],['Zoom in',()=>scene.zoom(1.25)],['Fit to screen',scene.fit]]){
      const btn=document.createElement('button');btn.textContent=label;btn.onclick=action;toolbar.append(btn);
    }
    mountScene(toolbar,scene);scene.update({...s,mode:'Bracket',slot:null},state,model,()=>{});scene.fit();
  }else{
    const panel=el('presentation');panel.innerHTML='<div class="review-work"><h2>Reflection Results</h2><div id="result-table"></div></div>';
    resultsTable(el('result-table'),{s,order:s.lastApplied||s.baseline,model,album});
  }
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
  document.querySelectorAll('[data-revisit]').forEach(b=>{
    const event=uncertain[Number(b.dataset.revisit)],game=preferences.games.find(g=>g.slot===event.slot&&!g.event&&g.pair.every(Boolean));
    b.disabled=!game;if(game)b.onclick=()=>change((d,s)=>{s.pair=game.pair;s.slot=game.slot;s.settled=false;awaitingNext=false;review=false;});
  });
  el('explore').remove();
  el('continue').onclick=()=>{review=false;render();};
  el('complete').onclick=()=>endSession();
}
function render(){
  const current=session(),keepScene=current&&!review&&!current.completed&&current.mode!=='Minimal'&&el('presentation').querySelector('.scene');
  const sidebar=el('session-sidebar'),scroll=sidebar.scrollTop;
  const focusId=document.activeElement.id,focusChoice=document.activeElement.dataset.choice;
  if(!keepScene){el('presentation').replaceChildren();hideScene();}
  const c=state.collections.find(c=>c.id===cid);if(!c){cid=state.active;return render();}
  el('collection').textContent=c.name;
  document.querySelector('a[href*="statistics.html"]').href='statistics.html?collection='+encodeURIComponent(cid);
  document.querySelector('a[href*="universe.html"]').href='universe.html?collection='+encodeURIComponent(cid);
  const s=past||session();
  el('session-intro').hidden=Boolean(s);
  el('presentation').hidden=!s;
  if(!s)setup();else if(s.completed)completed(s);else if(review){
    summary(s);const work=document.createElement('div');work.className='review-work';work.append(...el('app').childNodes);el('presentation').append(work);
  }else explore(s);
  if(s){
    const tools=document.createElement('div');tools.className='controls';tools.innerHTML='<button id="fresh">Start fresh</button><details><summary>Restore pre-session ranking</summary><p>Restore the order from the beginning of this Reflection and end the session?</p><button id="restore-session">Confirm restore</button></details>';
    (el('app').querySelector('.session-bar')||el('app')).append(tools);el('fresh').onclick=()=>{if(past){past=null;viewing=null;completedBracket=false;clearScene();render();}else endSession();};el('restore-session').closest('details').hidden=Boolean(past);el('restore-session').disabled=!matchesSaved(state,s);el('restore-session').onclick=()=>endSession(true);
  }
  const picker=document.createElement('label');picker.textContent='Choose collection ';
  const select=document.createElement('select');select.id='choose-collection';
  for(const c of state.collections)select.add(new Option(c.name+' · '+state.orders[c.id].length+' albums',c.id,false,c.id===cid));
  picker.append(select);
  el('app').prepend(picker);
  select.onchange=()=>{if(busy)return;past=null;setupMethod=el('method')?.value||setupMethod;viewing=null;forgetModel?.();cid=select.value;localStorage.setItem('reflection.collection',cid);history.replaceState(null,'','?collection='+encodeURIComponent(cid));review=false;awaitingNext=false;clearScene();render();};
  sidebar.scrollTop=scroll;
  const focus=focusId?el(focusId):focusChoice?document.querySelector('[data-choice="'+focusChoice+'"]'):null;
  focus?.focus({preventScroll:true});
  if(el('archive').open)archiveList();
  sidebarObserver.disconnect();
  if(sidebar.querySelector('.comparison:not([hidden])')){
    cancelAnimationFrame(frame);frame=requestAnimationFrame(sizeSidebarArt);sidebarObserver.observe(sidebar);sidebarObserver.observe(el('app'));
  }
}
function archiveList(){
  const root=el('history');root.replaceChildren();
  for(const item of (state.reflectionIndex||[]).filter(r=>r.cid===cid).reverse()){
    const details=document.createElement('details'),label=document.createElement('summary');
    label.textContent=item.date.slice(0,10)+' · '+item.count+' comparisons · '+(item.completed?'complete':item.status==='finished'?'ended':item.status);details.append(label);root.append(details);
    details.ontoggle=async()=>{if(!details.open||details.children.length>1)return;
      await prepareSession();const s=await archivedReflection(item.id);if(!s||!details.isConnected)return;
      if(s.completed){
        const button=document.createElement('button');button.textContent='View Reflection Results';
        button.onclick=()=>{past=s;viewing=null;review=false;completedBracket=false;el('archive').open=false;render();};details.append(button);
      }
      const p=document.createElement('p');p.textContent='Session ranking · '+(s.lastApplied||proposed(s)).map(id=>album(id).title).join(', ');details.append(p);
      for(const e of s.events){const line=document.createElement('div');line.textContent=e.pair.map(id=>album(id).title).join(' / ')+' · '+response[e.choice]+' '+(e.note||'');details.append(line);}
      const exp=document.createElement('button');exp.textContent='Export session';exp.onclick=async()=>{const {makeBackup}=await import('./portability.js');const file=makeBackup({...state,reflections:[s]},s.cid);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}));a.download='reflection-'+s.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
      const del=document.createElement('button');del.textContent='Delete session…';del.onclick=()=>{del.textContent='Confirm delete session';del.onclick=()=>change(d=>{d.reflectionIndex=d.reflectionIndex.filter(r=>r.id!==s.id);});};details.append(exp,del);
    };
  }
  if(!root.childElementCount)root.textContent='No previous Reflections.';
}
el('archive').ontoggle=()=>{if(el('archive').open)archiveList();else el('history').replaceChildren();};
window.addEventListener('pageshow',e=>{if(e.persisted){past=null;viewing=null;review=false;awaitingNext=false;clearScene();forgetModel?.();readStore().then(next=>{state=next;render();});}});
document.onkeydown=e=>{if(session()?.settled||!session()||review||busy||e.repeat||e.target.closest('input,select,textarea,button,[contenteditable]'))return;const choice={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'same'}[e.key];if(choice){e.preventDefault();decide(choice);}};
watchStore(next=>{if(!busy&&next.revision!==state.revision){state=next;render();}});render();

requestAnimationFrame(()=>import('./register.js'));

}
startReflection().catch(()=>{const link=document.createElement('a');link.href='./index.html';link.textContent='Open Rankings to recover your archive';document.body.prepend(link);});
