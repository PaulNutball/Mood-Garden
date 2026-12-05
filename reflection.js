import {bracket,schedule,seedBracket} from './bracket.js';
import './register.js';
import {readStore,saveStore,watchStore} from './store.js';
import {matchesCollection} from './collection-search.js';
import {estimate,nextPair,proposed} from './reflection-engine.js';

const el=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
let state=await readStore(), cid=new URLSearchParams(location.search).get('collection')||localStorage.getItem('reflection.collection')||state.active,busy=false;
let setupMethod;
let previousPositions=new Map();
let camera={x:0,y:0,z:1},review=false;
const session=()=>state.reflections?.find(s=>s.cid===cid&&s.status==='active');
const album=id=>state.albums[id]||{title:id,artist:''};
const options=(items,current)=>items.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const cover=(id,cls='')=>album(id).image?'<img class="'+cls+'" src="'+esc(album(id).image)+'" alt="">':'<span class="placeholder '+cls+'"></span>';
const name=id=>esc(album(id).title);
const methods=['Adaptive','Random','Existing ranking','Musical similarity'], modes=['Minimal','Organic Universe','Bracket'];
async function change(fn){
  if(busy)return;busy=true;
  try{const draft=structuredClone(state);draft.reflections??=[];const active=draft.reflections.find(s=>s.cid===cid&&s.status==='active');
    if(active&&active.version<3){active.seeding??=[...active.ids];active.version=3;active.engine=3;}
    fn(draft,active);state=await saveStore(draft);el('message').textContent='';}
  catch(e){state=await readStore();el('message').textContent=e.name==='VersionError'?'Your archive changed in another tab. Please retry.':e.message;}
  finally{busy=false;render();}
}
function setup(){
  const ids=state.orders[cid];
  el('app').innerHTML='<div class="controls"><label>Initial pairings <select id="method">'+options(methods,setupMethod)+'</select></label></div><details><summary>Choose albums · '+ids.length+'</summary><label>From rank <input type="number" id="from" min="1" value="1"></label><label>Through <input type="number" id="to" value="'+ids.length+'"></label><input id="filter" placeholder="Title, artist, year or genre"><button id="choose">Select matches</button><div class="scope">'+ids.map((id,i)=>'<label><input type="checkbox" checked value="'+esc(id)+'"> '+(i+1)+' · '+name(id)+'</label>').join('')+'</div></details><button id="start">Begin reflection</button>';
  el('choose').onclick=()=>document.querySelectorAll('.scope input').forEach((box,i)=>{box.checked=i+1>=Number(el('from').value)&&i+1<=Number(el('to').value)&&matchesCollection(album(box.value),el('filter').value);});
  el('start').onclick=()=>{
    const picked=[...document.querySelectorAll('.scope input:checked')].map(b=>b.value);
    if(picked.length<2){el('message').textContent='Choose at least two albums.';return;}
    change(d=>{const s={version:3,engine:3,id:crypto.randomUUID(),cid,date:new Date().toISOString(),baseline:[...ids],ids:picked,events:[],method:el('method').value,mode:'Minimal',seed:Math.random()*10000,status:'active'};s.seeding=seedBracket(s,d.albums);const first=schedule(s);s.slot=first.slot;s.pair=first.pair;d.reflections.push(s);review=false;});
  };
}
const response={left:'Preferred the first album',right:'Preferred the second album',same:'Same-Same but Different',skip:'Skipped'};
function decide(choice){const note=el('note')?.value||'';change((d,s)=>{s.events.push({pair:s.pair,choice,note,slot:s.slot});delete s.refined;const next=schedule(s);s.settled=!next.pair;
    if(next.pair)s.pair=next.pair;s.slot=next.slot;
  });}
function explore(s){
  const controls='<div class="controls"><label>View <select id="mode">'+options(modes,s.mode)+'</select></label><button id="undo" '+(!s.events.length?'disabled':'')+'>Undo</button><button id="finish">Review ranking</button></div>';
  const card=(id,side)=>'<button class="cover" data-choice="'+side+'">'+cover(id)+'<strong>'+name(id)+'</strong><small>'+esc([album(id).artist,album(id).year].filter(Boolean).join(' · '))+'</small></button>';
  const model=estimate(s), cycles=model.graph?.groups.filter(g=>g.length>1).length||0;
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
  el('mode').onchange=()=>change((d,s)=>s.mode=el('mode').value);

  el('undo').onclick=()=>change((d,s)=>{const prior=s.events.pop();s.pair=prior.pair;s.slot=prior.slot;delete s.settled;delete s.refined;});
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
  el('visual').innerHTML='<div class="map" tabindex="0" aria-label="Emerging album positions. Arrow keys pan, plus and minus zoom."><div class="world">'+order.map((id,i)=>'<span title="'+esc(album(id).title)+'" class="tile '+(s.pair.includes(id)?'current':'')+'" style="top:'+i*15+'px;left:'+(Math.sin(i*1.8)*90+120)+'px">'+(album(id).image?'<img class="tile" src="'+esc(album(id).image)+'" alt="'+name(id)+'">':name(id))+'</span>').join('')+'</div></div>';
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
  const order=proposed(s), preferences=estimate(s),pos=new Map(order.map((id,i)=>[id,i]));
  const uncertain=[...preferences.seen.values()].filter(e=>e.choice==='same'||e.choice==='skip'||(e.choice==='left')!==(pos.get(e.pair[0])<pos.get(e.pair[1])));
  if(s.version>=2)for(const g of preferences.games.filter(g=>g.deferred&&!g.event)){
    if(!uncertain.some(e=>e.slot===g.slot))uncertain.push(s.events.findLast(e=>e.slot===g.slot));
  }
  if(preferences.graph)for(const record of preferences.graph.pairs.values()){
    const [a,b]=record.pair;
    if(preferences.graph.group.get(a)===preferences.graph.group.get(b)&&!uncertain.some(e=>e.pair.includes(a)&&e.pair.includes(b)))uncertain.push(record.events.at(-1));
  }
  const unresolved=new Set(uncertain.flatMap(e=>e.pair));
  function support(id,i){
    const graph=preferences.graph;if(!graph||!s.ids.includes(id))return '';
    if(graph.groups[graph.group.get(id)].length>1)return 'Contradictory preferences';
    if(unresolved.has(id))return 'Unresolved';
    const next=order.slice(i+1).find(x=>s.ids.includes(x));
    const prev=order.slice(0,i).reverse().find(x=>s.ids.includes(x));
    if(graph.edges.get(id).has(next)||graph.edges.get(prev)?.has(id))return 'Direct comparison';
    if(next&&graph.reaches(id,next)||prev&&graph.reaches(prev,id))return 'Inferred relationship';
    return preferences.count.get(id)?'Supporting evidence':'Original order';
  }
  const conflict=JSON.stringify(s.baseline)!==JSON.stringify(state.orders[cid]);
  el('app').innerHTML='<h2>Emerging ranking</h2><p>Albums with equal support keep their original order. You can refine their placement here.</p><table><tr><th>Original</th><th>Emerging</th><th>Movement</th></tr>'+order.map((id,i)=>{const delta=s.baseline.indexOf(id)-i;return '<tr><td>'+name(s.baseline[i])+'</td><td>'+name(id)+(' <small>'+support(id,i)+'</small>')+'</td><td>'+(delta>0?'↑ '+delta:delta<0?'↓ '+(-delta):'—')+(s.ids.includes(id)?' <button data-up="'+esc(id)+'" aria-label="Move '+name(id)+' up">↑</button>':'')+'</td></tr>';}).join('')+'</table><details open><summary>Revisit pairings</summary>'+uncertain.map((e,i)=>'<button data-revisit="'+i+'">'+e.pair.map(name).join(' · ')+' · '+response[e.choice]+'</button>').join('')+'<button id="explore">Explore an uncertain placement</button></details><div class="controls"><button id="accept" '+(conflict?'disabled':'')+'>Accept ranking</button><button id="continue">Continue reflecting</button><button id="discard">Discard proposal</button></div>'+(conflict?'<p>The accepted collection changed during this session. Start a new session to apply a ranking to the edited collection.</p>':'');
  document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>change((d,s)=>{const arr=proposed(s).filter(id=>s.ids.includes(id)),i=arr.indexOf(b.dataset.up);if(i>0)[arr[i-1],arr[i]]=[arr[i],arr[i-1]];s.refined=arr;}));
  document.querySelectorAll('[data-revisit]').forEach(b=>b.onclick=()=>change((d,s)=>{const event=uncertain[Number(b.dataset.revisit)];delete s.settled;s.pair=event.pair;s.slot=s.version>=2?bracket(s).games.find(g=>g.deferred&&!g.event&&g.pair.every(id=>event.pair.includes(id)))?.slot:null;review=false;}));
  const previous=document.createElement('details');previous.innerHTML='<summary>Comparison history · revisit a pairing</summary>';
  const records=[...preferences.seen.values()];
  records.forEach(e=>{const b=document.createElement('button');b.textContent=e.pair.map(id=>album(id).title).join(' / ');b.onclick=()=>change((d,s)=>{s.pair=e.pair;s.slot=bracket(s).games.find(g=>!g.event&&g.pair.every(id=>e.pair.includes(id)))?.slot??null;delete s.settled;review=false;});previous.append(b);});el('app').append(previous);
  el('continue').onclick=el('explore').onclick=()=>{review=false;render();};
  el('discard').onclick=()=>change((d,s)=>{s.status='discarded';review=false;});
  el('accept').onclick=()=>change((d,s)=>{if(conflict)throw Error('Collection changed.');const coords=d.spatial[cid],ys=d.orders[cid].map(id=>coords[id].y);d.orders[cid]=order;order.forEach((id,i)=>coords[id].y=ys[i]);s.status='accepted';review=false;});
}
function render(){
  const c=state.collections.find(c=>c.id===cid);if(!c){cid=state.active;return render();}
  el('collection').textContent=c.name;
  document.querySelector('a[href^="universe.html"]').href='universe.html?collection='+encodeURIComponent(cid);
  const s=session();if(!s)setup();else if(review)summary(s);else explore(s);
  const picker=document.createElement('label');picker.textContent='Choose collection ';
  const select=document.createElement('select');select.id='choose-collection';
  for(const c of state.collections)select.add(new Option(c.name+' · '+state.orders[c.id].length+' albums',c.id,false,c.id===cid));
  picker.append(select);
  if(!s)el('app').querySelector('details').before(picker);else el('app').prepend(picker);
  select.onchange=()=>{if(busy)return;setupMethod=el('method')?.value||setupMethod;cid=select.value;localStorage.setItem('reflection.collection',cid);history.replaceState(null,'','?collection='+encodeURIComponent(cid));review=false;previousPositions.clear();render();};
  el('history').innerHTML=(state.reflections||[]).filter(s=>s.cid===cid&&s.status!=='active').reverse().map(s=>'<details><summary>'+esc(s.date.slice(0,10)+' · '+s.status+' · '+s.method)+'</summary><p>Original · '+s.baseline.map(name).join(', ')+'</p><p>Emerging · '+proposed(s).map(name).join(', ')+'</p><button data-recalculate="'+esc(s.id)+'">Review with current engine</button><p class="recalculated"></p>'+s.events.map(e=>'<p>'+e.pair.map(name).join(' / ')+' · '+response[e.choice]+' '+esc(e.note)+'</p>').join('')+'</details>').join('')||'No previous sessions.';
}
el('history').onclick=e=>{
  const b=e.target.closest('[data-recalculate]');if(!b)return;
  const s=state.reflections.find(s=>s.id===b.dataset.recalculate);
  const corrected=proposed({...s,version:3,seeding:s.seeding||s.ids,refined:null});
  b.nextElementSibling.textContent='Recalculated · '+corrected.map(id=>album(id).title).join(', ');
};
document.onkeydown=e=>{if(session()?.settled||!session()||review||busy||e.repeat||e.target.closest('input,select,textarea,button,[contenteditable]'))return;const choice={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'same'}[e.key];if(choice){e.preventDefault();decide(choice);}};
watchStore(next=>{if(!busy&&next.revision!==state.revision){state=next;render();}});render();
