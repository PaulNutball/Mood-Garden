import './register.js';
import {collectionSearch,matchesCollection} from './collection-search.js';
import { readStore, saveStore, watchStore } from './store.js';
import {albumPicker} from './universe-sources.js';
import { layoutArchive, organize, sortByHeight } from './universe-layout.js';

const el = id => document.getElementById(id);
const stage = el('stage');
const jump = el('jump');
const world = el('world');
const detail = el('detail');
const camera = {x:0,y:0,z:1};
const buttons = new Map();
const pointers = new Map();
let archive, fields = [], current, selected, drag, pinch;
let painted = false, saving=false, panMode=false, space=false, cameraTimer;
const selection=new Set();
const cameraKey='mood-garden.camera';
let resume;
try{resume=JSON.parse(localStorage.getItem(cameraKey));}catch{}
const requested=new URLSearchParams(location.search).get('collection');
const refreshSources=albumPicker(()=>({archive,cid:current?.collection.id}),edit);
const keyOf = (field, id) => JSON.stringify([field.collection.id, id]);

function make(tag, cls, text) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (text !== undefined) element.textContent = text;
  return element;
}

function cover(album, parent, fallback) {
  if (!album.image) {parent.append(fallback); return;}
  const image = make('img');
  image.alt = '';
  image.draggable = false;
  image.addEventListener('error', () => image.replaceWith(fallback), {once:true});
  image.src = album.image;
  parent.append(image);
}

function fieldType(collection) {
  return collection.year ? collection.year + ' collection' : collection.sample ? 'Sample collection' : 'Custom collection';
}

function paintArchive(state) {
  const oldId = current?.collection.id;
  archive = state;
  fields = layoutArchive(state);
  current = fields.find(f => f.collection.id === (oldId || requested || resume?.cid || archive.active)) || fields[0];
  if (!current) {el('error').hidden = false;el('error').textContent='Create a ranking collection to explore your universe.';return;}
  const previousFocus = document.activeElement?.dataset.key;
  buttons.clear();
  const groups = document.createDocumentFragment();
  const options = document.createDocumentFragment();
  for (const field of fields) {
    const {collection, nodes, origin} = field;
    const group = make('section','field');
    group.style.left = origin + 'px';
    group.setAttribute('aria-label',collection.name);
    const title = make('div','field-title');
    title.append(make('span','field-label',fieldType(collection) + ' · ' + nodes.length + (nodes.length===1?' album':' albums')),make('h2','',collection.name));
    field.title=title;
    if(nodes.length){
      const box=nodes.reduce((b,n)=>({left:Math.min(b.left,n.x),right:Math.max(b.right,n.x+n.size),top:Math.min(b.top,n.y)}),{left:Infinity,right:-Infinity,top:Infinity});
      title.style.left=(box.left+box.right)/2-320+'px';title.style.top=box.top-90+'px';
    }
    group.append(title);
    if (!nodes.length) group.append(make('p','empty','Add records in Rankings to start this collection.'));
    for (const node of nodes) {
      const album = archive.albums[node.id];
      if (!album) continue;
      const button = make('button','record');
      button.type = 'button';
      const key = keyOf(field, node.id);
      button.dataset.key = key;
      button.setAttribute('aria-label','#' + node.rank + ' ' + album.title + ' by ' + album.artist + ', ' + collection.name);
      button.style.left = node.x + 'px';
      button.style.top = node.y + 'px';
      button.style.width = button.style.height = node.size + 'px';
      button.style.setProperty('--tilt',node.tilt + 'deg');
      button.style.setProperty('--delay',(-node.rank % 9) + 's');
      const jacket = make('span','jacket');
      cover(album, jacket, make('b','',album.title));
      const badge = make('span','rank-badge',String(node.rank).padStart(2,'0'));
      badge.setAttribute('aria-hidden','true');
      button.append(jacket,badge);
      buttons.set(key,{field,node,button,album});
      group.append(button);
    }
    groups.append(group);
    const option = make('option','',(collection.year ? collection.year + ' · ' : '') + collection.name);
    option.value = collection.id;
    options.append(option);
  }
  jump.replaceChildren(options);
  world.replaceChildren(groups);
  for(const id of selection)if(!buttons.has(keyOf(current,id)))selection.delete(id);
  setCurrent(current, false);
  if (!painted) {
    painted=true;
    if(resume?.cid===current.collection.id && [resume.x,resume.y,resume.z].every(Number.isFinite) && resume.z>0){
      camera.z=resume.z;camera.x=stage.clientWidth/2-(resume.x+current.origin)*camera.z;
      camera.y=stage.clientHeight/2-resume.y*camera.z;draw();
    } else fit(current,true);
  } else draw();
  if(!el('sources').hidden)refreshSources();
  if (previousFocus && buttons.has(previousFocus)) buttons.get(previousFocus).button.focus({preventScroll:true});
}

function showDetails(key) {
  const entry = buttons.get(key);
  const content = document.createDocumentFragment();
  if (entry) {
    const {album, field, node} = entry;
    cover(album,content,make('span','empty-cover'));
    const text = make('div');
    text.append(make('div','overline','Rank '+node.rank+' · '+field.collection.name),
      make('h3','',album.title),make('p','',[album.artist,album.year].filter(Boolean).join(' · ')));
    content.append(text);
    el('edit').href = './index.html?collection='+encodeURIComponent(field.collection.id);
  } else {
    content.append(make('p','','Select a cover to inspect it.'));
    el('edit').href = './index.html?collection='+encodeURIComponent(current.collection.id);
  }
  detail.replaceChildren(content);
}

function setCurrent(field, resetSelection = true) {
  if(resetSelection || current?.collection.id!==field.collection.id)selection.clear();
  if(current?.title && current!==field)current.title.style.opacity='1';
  current=field;
  const url=new URL(location.href);
  if(url.searchParams.has('collection') && url.searchParams.get('collection')!==field.collection.id){
    url.searchParams.set('collection',field.collection.id);
    history.replaceState(null,'',url);
  }
  document.querySelector('.mast nav a').href='./index.html?collection='+encodeURIComponent(field.collection.id);
  document.querySelector('a[href*="statistics.html"]').href='statistics.html?collection='+encodeURIComponent(field.collection.id);
  document.querySelector('a[href*="reflection.html"]').href='reflection.html?collection='+encodeURIComponent(field.collection.id);
  jump.value=field.collection.id;
  refreshSearch();
  updateTitle();
  if(!el('sources').hidden)refreshSources();
  updateSelection();
  scheduleCamera();
}

function bounds(field, topOnly = false) {
  const nodes = topOnly ? field.nodes.slice(0,8) : field.nodes;
  let left = -190, right = 190, top=-115, bottom = 100;
  for (const n of nodes) {
    top=Math.min(top,n.y-16);left = Math.min(left,n.x-16); right=Math.max(right,n.x+n.size+16); bottom=Math.max(bottom,n.y+n.size+14);
  }
  return {left:left+field.origin,right:right+field.origin,top,bottom};
}

function allBounds() {
  const boxes=fields.map(field=>bounds(field));
  return boxes.reduce((a,b)=>({left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),
    top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)}));
}

function framedScale(box) {
  const w = stage.clientWidth, h = stage.clientHeight;
  return Math.min((w-32)/(box.right-box.left), (h-52)/(box.bottom-box.top), 1.8);
}

function frame(box) {
  camera.z = framedScale(box);
  camera.x = stage.clientWidth/2-(box.left+box.right)*camera.z/2;
  camera.y = (stage.clientHeight-26)/2-(box.top+box.bottom)*camera.z/2;
  draw();
}

function fit(field, preview=false) {frame(bounds(field,preview));}

function zoom(factor,px=stage.clientWidth/2,py=stage.clientHeight/2) {
  const next = Math.max(Math.min(.15,framedScale(allBounds())), Math.min(3.8,camera.z*factor));
  const ratio = next/camera.z;
  camera.x = px-(px-camera.x)*ratio;
  camera.y = py-(py-camera.y)*ratio;
  camera.z = next;
  draw();
}

function updateTitle(){
  if(!current)return;
  const box=current.title.querySelector('h2').getBoundingClientRect(), view=stage.getBoundingClientRect();
  const show=camera.z*33<13 || box.top<view.top || box.bottom>view.bottom || (box.left+box.right)/2<view.left || (box.left+box.right)/2>view.right;
  current.title.style.opacity=show?'0':'1';
  el('sticky-name').textContent=show?current.collection.name:'';
}
function refreshSearch(){
  const results=el('find-results'),term=el('find-term').value.trim();
  results.replaceChildren();
  for(const {button,field,node,album} of buttons.values()){
    const active=term && field===current, match=active && matchesCollection(album,term);
    button.classList.toggle('muted-match',Boolean(active&&!match));
    button.classList.toggle('found-match',Boolean(match));
    if(match){
      const result=make('button','',node.rank+' · '+album.title+' — '+album.artist);
      result.onclick=()=>{
        selection.clear();selection.add(node.id);updateSelection();
        camera.z=Math.max(camera.z,0.85);
        camera.x=stage.clientWidth/2-(field.origin+node.x+node.size/2)*camera.z;
        camera.y=stage.clientHeight/2-(node.y+node.size/2)*camera.z;draw();
        button.focus({preventScroll:true});
      };
      results.append(result);
    }
  }
  if(term&&!results.childElementCount)results.textContent='No matching albums.';
}
collectionSearch(refreshSearch);

function draw() {
  scheduleCamera();
  world.style.transform = 'translate('+camera.x+'px,'+camera.y+'px) scale('+camera.z+')';
  updateTitle();
  el('scale').textContent = Math.round(camera.z*100)+'%';
}

function starfield() {
  const canvas = el('sky');
  const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(devicePixelRatio || 1,2);
  canvas.width=w*dpr; canvas.height=h*dpr;
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr,dpr);
  let seed=547;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for (let i=0; i<w*h/1250; i++) {
    const x=random()*w,y=random()*h,r=.35+random()*.79;
    ctx.fillStyle='rgba(219,208,233,'+(.18+random()*.49)+')';
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    if (i%63===0) {ctx.fillRect(x-.4,y-2.5,.8,5);ctx.fillRect(x-2.5,y-.4,5,.8);}
  }
  // Thin arcs along the distant rim give the plane depth behind the record sleeves.
  for(let i=0;i<5;i++){
    ctx.strokeStyle='rgba(163,146,187,'+(.105-i*.013)+')';
    ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(w*.51,h*.48,w*(.59+i*.024),h*(.58+i*.025),-.16,0,Math.PI*2);ctx.stroke();
  }
}

function targetKey(event) {return event.target.closest('.record')?.dataset.key;}
function saveCamera(){
  if(!painted || !current)return;
  const pose={cid:current.collection.id,x:(stage.clientWidth/2-camera.x)/camera.z-current.origin,
    y:(stage.clientHeight/2-camera.y)/camera.z,z:camera.z};
  try{localStorage.setItem(cameraKey,JSON.stringify(pose));}catch{}
}
function scheduleCamera(){clearTimeout(cameraTimer);cameraTimer=setTimeout(saveCamera,120);}
window.addEventListener('pagehide',saveCamera);
function updateSelection(){
  selected=keyOf(current,selection.values().next().value ?? current.nodes[0]?.id);
  for(const {button,field,node} of buttons.values())
    button.setAttribute('aria-pressed',String(field===current && selection.has(node.id)));
  el('selection-tools').hidden=!selection.size;
  if(!selection.size)el('edit-selection').setAttribute('aria-expanded','false');
  el('selected-count').textContent=selection.size+' selected';
  for(const direction of ['undo','redo'])el(direction).disabled=!archive.history?.[current.collection.id]?.[direction]?.length;
  showDetails(selected);
}
async function edit(change,direction){
  if(saving||!archive)return false;
  saving=true;
  const draft=structuredClone(archive),cid=current.collection.id;
  try {
    change(draft,cid);
    const result=await saveStore(draft,{cid,direction});
    paintArchive(result);
    el('error').hidden=true;
    return true;
  } catch(error){
    paintArchive(await readStore());
    el('error').textContent=error.name==='VersionError'?'Another view saved first. Please repeat your edit.':'This edit could not be saved.';
    el('error').hidden=false;return false;
  }finally{saving=false;}
}
function resizeSelection(factor){
  return edit((draft,cid)=>{
    for(const id of selection){
      const point=draft.spatial[cid][id];
      point.size=Math.max(12,Math.min(4096,point.size*factor));point.manual=true;
    }
  });
}
function chooseMode(pan){
  panMode=pan;stage.classList.toggle('pan',pan||space);
  el('select-mode').setAttribute('aria-pressed',String(!pan));el('pan-mode').setAttribute('aria-pressed',String(pan));
}
el('select-mode').onclick=()=>chooseMode(false);
el('pan-mode').onclick=()=>chooseMode(true);
el('clear').onclick=()=>{selection.clear();updateSelection();};
el('select-all').onclick=()=>{for(const n of current.nodes)selection.add(n.id);updateSelection();};
el('shrink').onclick=()=>resizeSelection(1/1.2);
el('grow').onclick=()=>resizeSelection(1.2);
el('apply').onclick=()=>edit((draft,cid)=>organize(draft,cid,selection,el('arrangement').value));
el('remove').onclick=()=>edit((draft,cid)=>{draft.orders[cid]=draft.orders[cid].filter(id=>!selection.has(id));});
for(const d of ['undo','redo'])el(d).onclick=()=>edit(()=>{},d);

function nearestField() {
  const center=(stage.clientWidth/2-camera.x)/camera.z;
  const next=fields.reduce((a,b)=>Math.abs(a.origin-center)<Math.abs(b.origin-center)?a:b);
  if(next!==current)setCurrent(next);
}
function point(event){const r=stage.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
function distance(a,b){return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));}
function toggle(id){if(selection.has(id))selection.delete(id);else selection.add(id);}
function translate(draft,cid,ids,dx,dy){
  for(const id of ids){draft.spatial[cid][id].x+=dx;draft.spatial[cid][id].y+=dy;}
  if(dy)sortByHeight(draft,cid);
}
function preview(dx,dy){
  const ids=archive.orders[current.collection.id],points=archive.spatial[current.collection.id];
  const y=id=>points[id].y+(selection.has(id)?dy:0);
  const sorted=[...ids].sort((a,b)=>y(a)-y(b));
  sorted.forEach((id,i)=>{
    const {button,node}=buttons.get(keyOf(current,id));
    if(selection.has(id)){
      button.style.left=node.x+dx+'px';button.style.top=node.y+dy+'px';
    }
    button.querySelector('.rank-badge').textContent=String(i+1).padStart(2,'0');
  });
}
function marquee(start,end,base){
  const left=Math.min(start.x,end.x),top=Math.min(start.y,end.y);
  const right=Math.max(start.x,end.x),bottom=Math.max(start.y,end.y);
  const box=el('marquee');box.hidden=false;
  Object.assign(box.style,{left:left+'px',top:top+'px',width:(right-left)+'px',height:(bottom-top)+'px'});
  selection.clear();for(const id of base)selection.add(id);
  for(const node of current.nodes){
    const x=camera.x+(current.origin+node.x)*camera.z,y=camera.y+node.y*camera.z,size=node.size*camera.z;
    if(x<=right&&x+size>=left&&y<=bottom&&y+size>=top)selection.add(node.id);
  }
  updateSelection();
}
function resetGesture(){
  drag=null;pinch=null;pointers.clear();el('marquee').hidden=true;stage.classList.remove('moving');
}
world.addEventListener('focusin',e=>{
  const entry=buttons.get(targetKey(e));if(!entry||drag)return;
  if(entry.field!==current)setCurrent(entry.field);
  showDetails(keyOf(entry.field,entry.node.id));
  const rect=entry.button.getBoundingClientRect(),r=stage.getBoundingClientRect();
  if(rect.left<r.left||rect.right>r.right||rect.top<r.top||rect.bottom>r.bottom){
    camera.x+=r.left+r.width/2-rect.left-rect.width/2;
    camera.y+=r.top+r.height/2-rect.top-rect.height/2;draw();
  }
});
world.addEventListener('click',e=>{
  if(e.detail!==0 || drag)return;
  const entry=buttons.get(targetKey(e));if(!entry)return;
  if(entry.field!==current)setCurrent(entry.field);
  if(e.shiftKey||e.metaKey||e.ctrlKey)toggle(entry.node.id);
  else {selection.clear();selection.add(entry.node.id);}
  updateSelection();
});
world.addEventListener('pointerover',e=>{const k=targetKey(e);if(k&&!drag&&e.pointerType==='mouse')showDetails(k);});
world.addEventListener('pointerout',e=>{if(targetKey(e)&&!drag)showDetails(selected);});

stage.addEventListener('pointerdown',e=>{
  if(saving||!current||e.button>1||e.target.closest('a'))return;
  const p=point(e),entry=buttons.get(targetKey(e));
  pointers.set(e.pointerId,p);
  stage.setPointerCapture(e.pointerId);
  if(pointers.size===2){
    if(drag?.type==='move')preview(0,0);
    const [a,b]=pointers.values();
    pinch={distance:distance(a,b),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    drag=null;el('marquee').hidden=true;return;
  }
  if(pointers.size>2)return;
  const modifier=e.shiftKey||e.metaKey||e.ctrlKey;
  const type=space||panMode||e.button===1?'pan':entry?'move':'box';
  drag={p,type,modifier,tx:camera.x,ty:camera.y,moved:false};
  if(type==='move'){
    if(entry.field!==current)setCurrent(entry.field);
    const id=entry.node.id;
    drag.id=id;drag.wasSelected=selection.has(id);
    if(!drag.wasSelected){if(!modifier)selection.clear();selection.add(id);}
  }else if(type==='box'){
    drag.base=modifier?[...selection]:[];
    if(!modifier)selection.clear();
  }
  stage.focus({preventScroll:true});
  updateSelection();e.preventDefault();
});
stage.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  const p=point(e);pointers.set(e.pointerId,p);
  if(pinch && pointers.size===2){
    const [a,b]=pointers.values(),dist=distance(a,b),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    camera.x+=x-pinch.x;camera.y+=y-pinch.y;zoom(dist/pinch.distance,x,y);
    pinch={distance:dist,x,y};return;
  }
  if(!drag)return;
  const dx=p.x-drag.p.x,dy=p.y-drag.p.y;
  if(!drag.moved && Math.hypot(dx,dy)<3)return;
  drag.moved=true;stage.classList.add('moving');
  if(drag.type==='move')preview(dx/camera.z,dy/camera.z);
  else if(drag.type==='box')marquee(drag.p,p,drag.base);
  else{camera.x=drag.tx+dx;camera.y=drag.ty+dy;draw();}
});
stage.addEventListener('pointerup',e=>{
  if(!pointers.has(e.pointerId))return;
  const done=drag,p=point(e);
  resetGesture();
  if(!done)return;
  if(done.type==='pan'){nearestField();return;}
  if(done.type!=='move')return;
  if(done.moved){
    const ids=[...selection];
    edit((draft,cid)=>translate(draft,cid,ids,(p.x-done.p.x)/camera.z,(p.y-done.p.y)/camera.z));
  }else{
    if(done.modifier && done.wasSelected)selection.delete(done.id);
    if(!done.modifier){selection.clear();selection.add(done.id);}
    updateSelection();
  }
});
stage.addEventListener('pointercancel',()=>{resetGesture();paintArchive(archive);});
let trackpadScale=null;
stage.addEventListener('gesturestart',event=>{
  event.preventDefault();trackpadScale=event.scale||1;
},{passive:false});
stage.addEventListener('gesturechange',event=>{
  event.preventDefault();
  if(current && !drag && trackpadScale && event.scale>0){
    const p=point(event);zoom(event.scale/trackpadScale,p.x,p.y);
    trackpadScale=event.scale;
  }
},{passive:false});
stage.addEventListener('gestureend',event=>{event.preventDefault();trackpadScale=null;},{passive:false});
stage.addEventListener('wheel',event=>{
  event.preventDefault();
  if(!current||drag||trackpadScale)return;
  const unit=event.deltaMode===1?16:event.deltaMode===2?stage.clientHeight:1;
  if(event.ctrlKey || event.metaKey){
    const p=point(event);zoom(Math.exp(-event.deltaY*unit*.012),p.x,p.y);
  }else{
    camera.x-=(event.shiftKey&&!event.deltaX?event.deltaY:event.deltaX)*unit;
    camera.y-=(event.shiftKey&&!event.deltaX?0:event.deltaY)*unit;
    draw();nearestField();
  }
},{passive:false});
stage.addEventListener('keydown',event=>{
  if (!current) return;
  if(selection.size && !panMode && event.key.startsWith('Arrow')){
    event.preventDefault();const n=event.shiftKey?10:1;
    const dx=event.key==='ArrowLeft'?-n:event.key==='ArrowRight'?n:0;
    const dy=event.key==='ArrowUp'?-n:event.key==='ArrowDown'?n:0;
    edit((draft,cid)=>translate(draft,cid,selection,dx,dy));return;
  }
  const step=event.shiftKey?150:60;
  switch(event.key){
    case 'ArrowLeft':camera.x+=step;break;
    case 'ArrowRight':camera.x-=step;break;
    case 'ArrowUp':camera.y+=step;break;
    case 'ArrowDown':camera.y-=step;break;
    case '+':case '=':zoom(1.25);break;
    case '-':zoom(.8);break;
    case 'Home':fit(current);break;
    default:return;
  }
  event.preventDefault();draw();nearestField();
});
jump.addEventListener('change',()=>{
  const field=fields.find(f=>f.collection.id===jump.value);
  if(field){setCurrent(field);fit(field,true);}
});
el('fit').onclick=()=>{if(current)fit(current);};
el('all').onclick=()=>{if(current)frame(allBounds());};
el('less').onclick=()=>{if(current)zoom(.8);};
el('more').onclick=()=>{if(current)zoom(1.25);};
let lastWidth=stage.clientWidth,lastHeight=stage.clientHeight;
new ResizeObserver(()=>{
  const w=stage.clientWidth,h=stage.clientHeight;
  starfield();
  if(painted){camera.x+=(w-lastWidth)/2;camera.y+=(h-lastHeight)/2;draw();}
  lastWidth=w;lastHeight=h;
}).observe(stage);

window.addEventListener('keydown',e=>{
  if(e.target.closest('input,textarea,select')||!current)return;
  const mod=e.metaKey||e.ctrlKey,key=e.key.toLowerCase();
  if(mod && key==='z'){e.preventDefault();el(e.shiftKey?'redo':'undo').click();}
  else if(mod && key==='a'){e.preventDefault();el('select-all').click();}
  else if(key==='escape'){resetGesture();selection.clear();paintArchive(archive);stage.focus();}
  else if(e.code==='Space' && (e.target===stage||e.target===document.body)){e.preventDefault();space=true;chooseMode(panMode);}
});
window.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;chooseMode(panMode);}});
window.addEventListener('blur',()=>{space=false;chooseMode(panMode);if(drag){resetGesture();paintArchive(archive);}});
try {
  paintArchive(await readStore());
  watchStore(state=>{
    if(!saving && state.revision!==archive.revision){resetGesture();paintArchive(state);}
  });
  window.addEventListener('pageshow',async event=>{if(event.persisted)paintArchive(await readStore());});
} catch {
  el('error').hidden=false;
  el('error').textContent='Your archive could not be opened. Reload this page or open Rankings to check local storage.';
}

el('edit-selection').onclick=()=>{const b=el('edit-selection');b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));};
document.addEventListener('keydown',e=>{if(e.key==='Escape')el('edit-selection').setAttribute('aria-expanded','false');});
