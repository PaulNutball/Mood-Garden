import './register.js';
import {readStore,saveStore,watchStore} from './store.js';
import {matchesCollection} from './collection-search.js';
import {estimate,nextPair,proposed} from './reflection-engine.js';

const el=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
let state=await readStore(), cid=new URLSearchParams(location.search).get('collection')||state.active,busy=false;
let previousPositions=new Map();
let camera={x:0,y:0,z:1},review=false;
const session=()=>state.reflections?.find(s=>s.cid===cid&&s.status==='active');
const album=id=>state.albums[id]||{title:id,artist:''};
const options=(items,current)=>items.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const cover=(id,cls='')=>album(id).image?'<img class="'+cls+'" src="'+esc(album(id).image)+'" alt="">':'<span class="placeholder '+cls+'"></span>';
const name=id=>esc(album(id).title);
const methods=['Adaptive','Random','Existing ranking','Musical similarity'], depths=['Quick','Deep','Open'], modes=['Minimal','Organic Universe','Bracket'];
async function change(fn){
  if(busy)return;busy=true;
  try{const draft=structuredClone(state);draft.reflections??=[];fn(draft,draft.reflections.find(s=>s.cid===cid&&s.status==='active'));state=await saveStore(draft);el('message').textContent='';}
  catch(e){state=await readStore();el('message').textContent=e.name==='VersionError'?'Your archive changed in another tab. Please retry.':e.message;}
  finally{busy=false;render();}
}
function setup(){
  const ids=state.orders[cid];
  el('app').innerHTML='<div class="controls"><label>Initial pairings <select id="method">'+options(methods)+'</select></label><label>Depth <select id="depth">'+options(depths)+'</select></label></div><details><summary>Choose albums · '+ids.length+'</summary><label>From rank <input type="number" id="from" min="1" value="1"></label><label>Through <input type="number" id="to" value="'+ids.length+'"></label><input id="filter" placeholder="Title, artist, year or genre"><button id="choose">Select matches</button><div class="scope">'+ids.map((id,i)=>'<label><input type="checkbox" checked value="'+esc(id)+'"> '+(i+1)+' · '+name(id)+'</label>').join('')+'</div></details><button id="start">Begin reflection</button>';
  el('choose').onclick=()=>document.querySelectorAll('.scope input').forEach((box,i)=>{box.checked=i+1>=Number(el('from').value)&&i+1<=Number(el('to').value)&&matchesCollection(album(box.value),el('filter').value);});
  el('start').onclick=()=>{
    const picked=[...document.querySelectorAll('.scope input:checked')].map(b=>b.value);
    if(picked.length<2){el('message').textContent='Choose at least two albums.';return;}
    change(d=>{const s={version:1,id:crypto.randomUUID(),cid,date:new Date().toISOString(),baseline:[...ids],ids:picked,events:[],method:el('method').value,depth:el('depth').value,mode:'Minimal',seed:Math.random()*10000,status:'active'};s.pair=nextPair(s,d.albums);d.reflections.push(s);review=false;});
  };
}
const response={left:'Preferred the first album',right:'Preferred the second album',same:'Same-Same but Different',skip:'Skipped'};
function decide(choice){const note=el('note')?.value||'';change((d,s)=>{s.events.push({pair:s.pair,choice,note});delete s.refined;s.pair=nextPair(s,d.albums);});}
function explore(s){
  const controls='<div class="controls"><label>View <select id="mode">'+options(modes,s.mode)+'</select></label><label>Depth <select id="depth">'+options(depths,s.depth)+'</select></label><button id="undo" '+(!s.events.length?'disabled':'')+'>Undo</button><button id="finish">Review ranking</button></div>';
  const card=(id,side)=>'<button class="cover" data-choice="'+side+'">'+cover(id)+'<strong>'+name(id)+'</strong><small>'+esc([album(id).artist,album(id).year].filter(Boolean).join(' · '))+'</small></button>';
  const target=s.ids.length*(s.depth==='Deep'?Math.ceil(Math.log2(s.ids.length)):1);
  el('app').innerHTML=controls+'<div id="visual"></div><h2>Which do you prefer?</h2><div class="pair">'+card(s.pair[0],'left')+card(s.pair[1],'right')+'</div><div class="options"><button data-choice="same">Same-Same but Different</button><button data-choice="skip">Skip pairing</button></div><label>Private note<br><textarea id="note" maxlength="2000" rows="2"></textarea></label><p>'+s.events.length+' pairings recorded · '+new Set(s.events.flatMap(e=>e.pair)).size+' of '+s.ids.length+' albums explored'+(s.depth!=='Open'&&s.events.length>=target?' · A good time to review':'')+'</p>';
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
  el('depth').onchange=()=>change((d,s)=>s.depth=el('depth').value);
  el('undo').onclick=()=>change((d,s)=>{s.pair=s.events.pop().pair;delete s.refined;});
  el('finish').onclick=()=>{review=true;render();};
  if(s.mode==='Bracket'){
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
  if(s.mode==='Organic Universe')spatial(s);
}
function spatial(s){
  const order=estimate(s).order;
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
  const unresolved=new Set(uncertain.flatMap(e=>e.pair));
  const conflict=JSON.stringify(s.baseline)!==JSON.stringify(state.orders[cid]);
  el('app').innerHTML='<h2>Emerging ranking</h2><p>Albums with equal support keep their original order. You can refine their placement here.</p><table><tr><th>Original</th><th>Emerging</th><th>Movement</th></tr>'+order.map((id,i)=>{const delta=s.baseline.indexOf(id)-i;return '<tr><td>'+name(s.baseline[i])+'</td><td>'+name(id)+(unresolved.has(id)||preferences.count.get(id)===0?' <small>Uncertain</small>':'')+'</td><td>'+(delta>0?'↑ '+delta:delta<0?'↓ '+(-delta):'—')+(s.ids.includes(id)?' <button data-up="'+esc(id)+'" aria-label="Move '+name(id)+' up">↑</button>':'')+'</td></tr>';}).join('')+'</table><details open><summary>Revisit pairings</summary>'+uncertain.map((e,i)=>'<button data-revisit="'+i+'">'+e.pair.map(name).join(' · ')+' · '+response[e.choice]+'</button>').join('')+'<button id="explore">Explore an uncertain placement</button></details><div class="controls"><button id="accept" '+(conflict?'disabled':'')+'>Accept ranking</button><button id="continue">Continue reflecting</button><button id="discard">Discard proposal</button></div>'+(conflict?'<p>The accepted collection changed during this session. Start a new session to apply a ranking to the edited collection.</p>':'');
  document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>change((d,s)=>{const arr=proposed(s).filter(id=>s.ids.includes(id)),i=arr.indexOf(b.dataset.up);if(i>0)[arr[i-1],arr[i]]=[arr[i],arr[i-1]];s.refined=arr;}));
  document.querySelectorAll('[data-revisit]').forEach(b=>b.onclick=()=>change((d,s)=>{s.pair=uncertain[Number(b.dataset.revisit)].pair;review=false;}));
  el('continue').onclick=el('explore').onclick=()=>{review=false;render();};
  el('discard').onclick=()=>change((d,s)=>{s.status='discarded';review=false;});
  el('accept').onclick=()=>change((d,s)=>{if(conflict)throw Error('Collection changed.');const coords=d.spatial[cid],ys=d.orders[cid].map(id=>coords[id].y);d.orders[cid]=order;order.forEach((id,i)=>coords[id].y=ys[i]);s.status='accepted';review=false;});
}
function render(){
  const c=state.collections.find(c=>c.id===cid);if(!c){cid=state.active;return render();}
  el('collection').textContent=c.name;
  document.querySelector('a[href^="universe.html"]').href='universe.html?collection='+encodeURIComponent(cid);
  const s=session();if(!s)setup();else if(review)summary(s);else explore(s);
  el('history').innerHTML=(state.reflections||[]).filter(s=>s.cid===cid&&s.status!=='active').reverse().map(s=>'<details><summary>'+esc(s.date.slice(0,10)+' · '+s.status+' · '+s.method+' · '+s.depth)+'</summary><p>Original · '+s.baseline.map(name).join(', ')+'</p><p>Emerging · '+proposed(s).map(name).join(', ')+'</p>'+s.events.map(e=>'<p>'+e.pair.map(name).join(' / ')+' · '+response[e.choice]+' '+esc(e.note)+'</p>').join('')+'</details>').join('')||'No previous sessions.';
}
document.onkeydown=e=>{if(!session()||review||busy||e.repeat||e.target.closest('input,select,textarea,button,[contenteditable]'))return;const choice={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'same'}[e.key];if(choice){e.preventDefault();decide(choice);}};
watchStore(next=>{if(!busy&&next.revision!==state.revision){state=next;render();}});render();
