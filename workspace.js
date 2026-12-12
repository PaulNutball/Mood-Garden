import {createCollection,duplicateCollection,addSelection,rankedAlbums,exportSnapshot,importCollection} from './collections.js';
import {exportPanel} from './export-panel.js';
import {proposed} from './reflection-engine.js';
import {collectionSearch,matchesCollection} from './collection-search.js';
import {libraryBrowser} from './library-browser.js';
import {readStore, saveStore, appendLibrary, addAlbums, addToLibrary, identityIndex, resolveAlbumId, watchStore} from './store.js';
import {placeAtRank} from './universe-layout.js';
import {providers} from './metadata.js';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
  rank:'<path d="M3 17h4V9H3zm7 0h4V4h-4zm7 0h4v-6h-4z"/>',
  library:'<path d="M3 4v16m4-16v16m4-16v16m3-15 5 14"/>',
  disc:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/>',
  panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  spotify:'<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M5.5 9q7-3 13 .8M6.5 12.4q5.7-2.4 11 .6M7.6 15.6q4.6-1.7 8.6.5" stroke="#171719" stroke-linecap="round"/>'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">'+icons[name]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
document.addEventListener('error',event=>{
  const image=event.target;
  if(!(image instanceof HTMLImageElement))return;
  const placeholder=document.createElement('span');
  placeholder.className=image.className;
  placeholder.setAttribute('aria-label','Artwork unavailable');
  image.replaceWith(placeholder);
},true);
const params = new URLSearchParams(location.search);
if (params.has('code')) {
  const auth = new URLSearchParams({action:'callback',code:params.get('code'),state:params.get('state')||''});
  location.replace('/api/spotify-auth?'+auth);
} else { start(); }

async function start() {
  let state;
  try {state=await readStore();}
  catch(error){document.querySelector('.backup').open=true;document.querySelector('.rail').classList.add('open');$('backup-status').textContent='Archive could not be opened. '+error.message+' Choose a backup to restore.';return;}
  let library=false, selected=state.orders[state.active][0], mode='details', tab='Search';
  let apiAvailable=true, connected=false, dragId=null, serial=0, timer;
  let results=[], query='', nextOffset=null, message='', busy=false;
  const order=()=>state.orders[state.active];
  const collection=()=>state.collections.find(c=>c.id===state.active);
  const list=()=>library?state.library:order();
  function notify(text){clearTimeout(timer);$('notice').textContent=text;timer=setTimeout(()=>$('notice').textContent='',5000);}
  let saving=false, source='musicbrainz';
  async function commit(fn, options) {
    if(saving){notify('Finishing your previous edit. Try again in a moment.');return false;}
    saving=true;
    try {
      const draft=structuredClone(state);
      fn(draft);
      state=await saveStore(draft,options);
      render();
      return true;
    } catch(error) {
      if(error.name==='VersionError') {
        state=await readStore();render();notify('The archive changed in another view. Please retry your edit.');
      } else notify(error.message||'Changes could not be saved. Check available browser storage.');
      return false;
    } finally {saving=false;}
  }
  function resetTools(){serial++;results=[];message='';nextOffset=null;busy=false;query='';}
  function openPanel(){document.body.classList.remove('hidden-panel');$('collapse').setAttribute('aria-label','Collapse panel');if(matchMedia('(max-width:800px)').matches){if(!library)document.body.classList.add('mobile-inspecting');else $('inspector').scrollIntoView({block:'start'});}}
  function selectCollection(id){
    closeTools();resetTools();library=false;mode='details';selected=state.orders[id]?.[0];commit(draft=>{draft.active=id;});
    document.querySelector('.rail').classList.remove('open');$('mobile-nav').setAttribute('aria-expanded','false');
  }
  collectionSearch(()=>render());
  let searchScope,anchor;
  const marked=new Set();
  function visibleRows(){return [...$('rows').querySelectorAll('.row')].map(r=>r.dataset.id);}
  function clearSelection(){marked.clear();anchor=null;}
  $('mark-all').onclick=()=>{visibleRows().forEach(id=>marked.add(id));render();};
  $('mark-none').onclick=()=>{clearSelection();render();};
  $('remove-marked').onclick=async()=>{const ids=new Set(marked);if(await commit(d=>{d.orders[d.active]=d.orders[d.active].filter(id=>!ids.has(id));})){clearSelection();render();}};
  document.addEventListener('keydown',e=>{
    if(library||e.target.closest('input,select,textarea,[contenteditable]'))return;
    if(e.key==='Escape'&&!e.defaultPrevented){clearSelection();render();}
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='a'){e.preventDefault();$('mark-all').click();}
  });
  function render(){
    const scope=library?null:state.active;
    if(searchScope!==scope){clearSelection();$('find-close').hidden=true;$('find-term').value='';searchScope=scope;}
    document.querySelector('.rank-tools').hidden=library;
    const c=collection(), active=state.reflections?.find(s=>s.cid===c.id&&s.status==='active'&&!s.live);
    const preview=!library&&active&&JSON.stringify(active.baseline)===JSON.stringify(order())&&$('order-view').value==='provisional';
    $('order-view').hidden=library||!active;
    $('order-view').onchange=render;
    const ids=preview?proposed(active):list();
    document.querySelectorAll('a[href*="statistics.html"]').forEach(a=>a.href=library?'statistics.html?library=1':'statistics.html?collection='+encodeURIComponent(c.id));
    document.querySelectorAll('a[href*="reflection.html"]').forEach(link=>link.href='reflection.html?collection='+encodeURIComponent(c.id));
    document.querySelectorAll('a[href*="universe.html"]').forEach(link=>{link.href='./universe.html?collection='+encodeURIComponent(c.id);});
    for(const direction of ['undo','redo'])$(direction).disabled=library || !state.history?.[c.id]?.[direction]?.length;
    if(!ids.includes(selected))selected=ids[0];
    $('rank-nav').classList.toggle('current',!library);$('lib-nav').classList.toggle('current',library);
    $('rank-nav').setAttribute('aria-pressed',String(!library));
    $('lib-nav').setAttribute('aria-pressed',String(library));
    $('title').textContent=library?'Album library':c.name;
    $('kind').textContent=library?'Imported records':c.sample?'Sample collection':c.year?c.year+' collection':'Custom collection';
    $('count').textContent=(preview?'Reflection in progress · ':'')+ids.length+' '+(ids.length===1?'album':'albums');
    $('rank-label').textContent=library?'':'Rank';
    $('add').textContent=library?'Add to library':'+ Add albums';
    const groups=[...new Set(state.collections.map(c=>c.year||'Collections'))].sort().reverse();
    if($('collections').contains($('collection-menu'))){$('collections').after($('collection-menu'));$('collection-menu').hidden=true;}
    $('collections').innerHTML=groups.map(g=>(g==='Collections'?'':'<div class="group">'+esc(g)+'</div>')+state.collections.filter(c=>(c.year||'Collections')===g).map(c=>'<div class="collection-line"><button class="collection '+(!library&&c.id===state.active?'active':'')+'" data-collection="'+esc(c.id)+'">'+icon('disc')+esc(c.name)+'<small>'+state.orders[c.id].length+'</small></button><button aria-expanded="false" aria-controls="collection-menu" data-manage="'+esc(c.id)+'" aria-label="Edit '+esc(c.name)+'">⋯</button></div>').join('')).join('');
    document.querySelector('.labels').hidden=library;
    $('rows').classList.toggle('ranking-list',!library);
    if(library&&!ids.length){
      $('rows').innerHTML='<div class="library-intro"><h2>Build your library</h2><p>Search for an album, enter it by hand or import your Spotify library. You can add a record to several collections and rank it differently in each one.</p></div>';
    }else if(library)mountMain($('rows'),state,c.id,bulkAdd,id=>{selected=id;mode='details';renderPanel();openPanel();});
    else $('rows').innerHTML=ids.map((id,i)=>{
      const a=state.albums[id];
      if(!matchesCollection(a,$('find-term').value))return '';
      return '<div class="row '+(marked.has(id)?'selected':'')+'" data-id="'+esc(id)+'" draggable="'+(!library&&!preview)+'"><span class="rank">'+(library?'':String(i+1).padStart(2,'0'))+'</span><button class="album" aria-current="'+(id===selected&&mode==='details')+'" aria-label="View '+esc(a.title)+' details">'+art(a)+'<span><span class="name">'+esc(a.title)+'</span><span class="artist">'+esc(a.artist)+'</span></span></button><span class="date">'+esc(a.year)+'</span><span class="handle" aria-hidden="true">'+(library?'':'⠿')+'</span></div>';
    }).join('') || '<p class="empty">'+($('find-term').value?'No matching albums.':'Add your first album to start ranking.')+'</p>';
    for(const id of marked)if(!ids.includes(id))marked.delete(id);
    $('bulk').hidden=library;$('bulk-actions').hidden=!marked.size;$('marked-count').textContent=marked.size+' selected';
    renderPanel();
  }
  function art(a,cls='thumb'){return a.image?'<img loading="lazy" draggable="false" class="'+cls+'" src="'+esc(a.image)+'" alt="">':'<span class="'+cls+'" aria-label="Artwork unavailable"></span>';}
  function renderPanel(){
    const current=$('rows').querySelector('.album[aria-current=true]');
    if(current)current.setAttribute('aria-current',String(mode==='details'));
    $('panel-label').textContent=mode==='add'?'Album sources':'Record details';
    if(mode==='add'){renderTools();return;}
    const a=state.albums[selected];
    if(!a){$('panel').innerHTML='<p class="empty">Select an album to see its details.</p>';return;}
    const pos=order().indexOf(a.id)+1;
    $('panel').innerHTML='<div class="details">'+art(a,'cover')+'<h3>'+esc(a.title)+'</h3><p>'+esc(a.artist)+'</p><div class="facts">Release year<b>'+esc(a.year||'Unknown')+'</b></div>'+
      (!library?'<div class="facts">Collection rank<b>'+String(pos).padStart(2,'0')+' / '+order().length+'</b></div><form id="move"><label>Move to position<input id="position" type="number" min="1" max="'+order().length+'" required value="'+pos+'"></label><button>Move</button></form><button class="textbtn" id="remove">Remove from ranking</button>':'<button id="to-rank" class="soft" '+(pos?'disabled':'')+'>'+ (pos?'Ranked in ':'Add to ')+esc(collection().name)+'</button>')+
      (a.id.startsWith('spotify:')?'<div><a class="source" href="https://open.spotify.com/album/'+encodeURIComponent(a.id.slice(8))+'" target="_blank" rel="noreferrer">Open on Spotify</a></div>':'')+'</div>';
  }
  const mountLibrary=libraryBrowser(),mountMain=libraryBrowser();
  function bulkAdd(ids){return commit(draft=>appendLibrary(draft,draft.active,ids));}
  function renderTools(){
    const tabs=library?['Search','Manual','Import']:['Search','Manual','Import','Library'];
    let body='';
    if(tab==='Library'){
      body='<div id="bulk-library"></div>';
    }else if(tab==='Manual'){
      body='<form id="manual"><label>Album title<input name="title" required maxlength="300"></label><label>Artist<input name="artist" required maxlength="300"></label><label>Release year (optional)<input name="year" type="number" min="1000" max="9999"></label><label>Artwork URL (optional)<input name="image" type="url" placeholder="https://…"></label><button class="soft">Add album</button></form>';
    }else if(tab==='Search'){
      body='<form id="search"><label>Catalog<select id="catalog">'+Object.entries(providers).filter(([id])=>id!=='spotify'||connected).map(([id,p])=>'<option value="'+id+'" '+(source===id?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><label>Album or artist<input id="query" value="'+esc(query)+'" required maxlength="200"></label><button class="soft">Search albums</button></form>'+resultList(results)+(nextOffset!==null?'<button id="more">More results</button>':'');
    }else if(!connected){
      body='<p>Connect Spotify to import saved albums or a playlist.</p><a href="/api/spotify-auth?action=start">Connect Spotify</a>';
    }else{
      body='<p>Import whole albums '+(library?'to your library.':'into '+esc(collection().name)+'.')+'</p><button id="saved-import">Import saved albums</button><form id="playlist"><label>Playlist link or ID<input required id="playlist-input" placeholder="Paste a Spotify playlist link"></label><button>Import playlist</button></form>';
    }
    $('panel').innerHTML='<div class="tool"><h3>'+(library?'Import albums':'Add albums')+'</h3><div class="tabs">'+tabs.map(t=>'<button data-tab="'+t+'" class="'+(tab===t?'active':'')+'">'+t+'</button>').join('')+'</div>'+body+(busy?'<progress aria-label="Loading albums"></progress>':'')+'<p role="status">'+esc(message)+'</p></div>';
    if(tab==='Library')mountLibrary($('bulk-library'),state,state.active,bulkAdd);
    if(busy)$('panel').querySelectorAll('form button,#more,#saved-import').forEach(b=>b.disabled=true);
  }
  function resultList(items){
    const index=identityIndex(state),members=new Set(library?state.library:order());
    return items.map(a=>{
    const exists=members.has(resolveAlbumId(state,a,index));
    return '<div class="result">'+art(a)+'<span><span class="name">'+esc(a.title)+'</span><span class="artist">'+esc(a.artist)+' · '+esc(a.year)+'</span></span><button data-add="'+esc(a.id)+'" aria-label="Add '+esc(a.title)+'" '+(exists?'disabled':'')+'>'+(exists?'✓':'+')+'</button></div>';
  }).join('');}
  async function request(fields){
    const resp=await fetch('/api/spotify-auth?'+new URLSearchParams(fields));
    if(!resp.headers.get('content-type')?.includes('application/json'))throw Error('Spotify requires the configured Vercel server.');
    const data=await resp.json();
    if(!resp.ok){if(resp.status===401)setConnection(false);throw Error(data.error||'Spotify request failed.');}
    return data;
  }
  function setConnection(value){connected=value;$('connect').lastElementChild.textContent=value?'Spotify connected':'Connect Spotify';}
  function insert(draft,albums){return library?addToLibrary(draft,albums):addAlbums(draft,draft.active,albums);}
  async function load(action, extra={}, append=false){
    const run=++serial;busy=true;message=action==='search'?'Searching…':'Importing albums…';renderTools();
    try{
      let offset=append?nextOffset:0, gathered=[];
      do {
        const page=action==='search'?await providers[source].search(extra.q,offset,request):await request({action,offset,...extra});
        if(run!==serial)return;
        gathered.push(...page.albums);offset=page.nextOffset;
        if(action!=='search'){message='Loaded '+gathered.length+' album records';renderTools();}
        if(action==='search')break;
      }while(offset!==null);
      if(action==='search'){results=append?results.concat(gathered):gathered;nextOffset=offset;message=results.length?'':'No albums found.';}
      else {let n=0;if(await commit(draft=>{n=insert(draft,gathered);}))message='Added '+n+' '+(n===1?'album.':'albums.');}
    }catch(e){if(run===serial)message=action==='search' && (e instanceof TypeError || e.name==='TimeoutError')?'Catalog unavailable. Try again or choose Manual.':e.message;}
    finally{if(run===serial){busy=false;renderPanel();}}
  }
  for(const direction of ['undo','redo'])$(direction).onclick=()=>commit(()=>{}, {cid:state.active,direction});
  let editing=null;
  $('collections').onclick=e=>{
    const manage=e.target.closest('[data-manage]');
    if(manage){
      const cid=manage.dataset.manage,again=editing===cid&&!$('collection-menu').hidden;
      closeTools();if(again)return;
      editing=cid;menuTrigger=manage;
      manage.closest('.collection-line').after($('collection-menu'));$('collection-menu').hidden=false;
      manage.setAttribute('aria-expanded','true');$('rename-one').focus();return;
    }
    if(e.target.closest('#collection-menu'))return;
    closeTools();const b=e.target.closest('[data-collection]');if(b)selectCollection(b.dataset.collection);};
  const toolsPanel=$('collection-tools');
  let disposeExport,menuTrigger,toolsTrigger;
  function closeTools(restoreFocus=false){
    disposeExport?.();disposeExport=null;
    toolsPanel.hidden=true;toolsPanel.replaceChildren();
    $('collection-menu').hidden=true;$('manage').hidden=true;
    for(const trigger of [menuTrigger,toolsTrigger])trigger?.setAttribute('aria-expanded','false');
    if(restoreFocus)(toolsTrigger?.isConnected?toolsTrigger:menuTrigger)?.focus();
    menuTrigger=toolsTrigger=null;
  }
  function showExport(cid,selection,trigger){
    const snap=exportSnapshot(state,cid,selection);closeTools();toolsTrigger=trigger;
    trigger?.setAttribute('aria-expanded','true');toolsPanel.hidden=false;
    disposeExport=exportPanel(toolsPanel,snap,()=>closeTools(true));toolsPanel.scrollIntoView({block:'nearest'});
  }
  function rename(cid){
    closeTools();editing=cid;const c=state.collections.find(c=>c.id===cid);
    $('manage').hidden=false;$('edit-name').value=c.name;$('edit-year').value=c.year||'';$('confirm-delete').hidden=true;$('edit-name').focus();$('edit-name').select();
  }
  $('rename-one').onclick=()=>rename(editing);
  $('delete-one').onclick=()=>{rename(editing);$('confirm-delete').hidden=false;$('delete-now').focus();};
  $('duplicate-one').onclick=async()=>{
    const source=editing;let created;
    if(await commit(d=>{created=duplicateCollection(d,source);})){
      library=false;mode='details';render();rename(created);notify('Collection duplicated. You can rename the copy.');
    }
  };
  $('export-one').onclick=()=>showExport(editing,null,menuTrigger);
  $('export-collection').onclick=()=>showExport(state.active,null,$('export-collection'));
  $('export-selection').onclick=()=>showExport(state.active,new Set(marked),$('export-selection'));
  $('import-one').onclick=()=>$('collection-file').click();
  $('collection-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      if(file.size>32*1024*1024)throw Error('Collection files must be 32 MiB or smaller.');
      const data=JSON.parse(await file.text());
      if(await commit(d=>importCollection(d,data))){closeTools();library=false;mode='details';render();notify('Imported '+collection().name+'.');}
    }catch(error){notify(error.message);}
  };
  $('add-selection').onclick=()=>{
    closeTools();toolsTrigger=$('add-selection');toolsTrigger.setAttribute('aria-expanded','true');toolsPanel.hidden=false;
    const cid=state.active,selection=new Set(marked);
    toolsPanel.innerHTML='<h3>Add selected albums to</h3><button id="from-selection">+ Create new collection</button><label>Find collection<input type="search" id="dest-filter"></label><div class="destinations"></div><button id="close-dest">Cancel</button>';
    $('close-dest').onclick=()=>closeTools(true);
    function drawDestinations(){
      const root=toolsPanel.querySelector('.destinations');root.replaceChildren();
      for(const c of state.collections.filter(c=>c.id!==cid&&c.name.toLowerCase().includes($('dest-filter').value.toLowerCase()))){
        const b=document.createElement('button');b.textContent=c.name;root.append(b);
        b.onclick=async()=>{
          const before=new Set(state.orders[c.id]);if([...selection].every(id=>before.has(id))){notify('All selected albums are already in '+c.name+'.');return;}
          let result;if(!await commit(d=>{result=addSelection(d,cid,c.id,selection);}))return;
          closeTools();notify(result.added.length+' added to '+c.name+' · '+result.skipped+' already present.');
          const snapshot=JSON.stringify([state.orders[c.id],state.spatial[c.id]]),undo=document.createElement('button');undo.textContent='Undo';$('notice').append(' ',undo);
          undo.onclick=async()=>{
            if(JSON.stringify([state.orders[c.id],state.spatial[c.id]])!==snapshot){notify('The destination has changed. Review its current ranking before undoing.');return;}
            if(await commit(()=>{},{cid:c.id,direction:'undo'}))notify('Addition to '+c.name+' undone.');
          };
        };
      }
    }
    $('dest-filter').oninput=drawDestinations;drawDestinations();$('dest-filter').focus();
    $('from-selection').onclick=()=>{
      toolsPanel.innerHTML='<form><h3>Create collection from '+selection.size+' selected albums</h3><label>Collection name<input required maxlength="70"></label><button>Create collection</button> <button type="button">Cancel</button></form>';
      const form=toolsPanel.firstElementChild,input=form.querySelector('input');input.focus();form.querySelector('[type=button]').onclick=()=>closeTools(true);
      form.onsubmit=async event=>{event.preventDefault();
        if(await commit(d=>{const ids=rankedAlbums(d,cid,selection).map(r=>r.id);if(!ids.length||ids.length!==selection.size)throw Error('The selected albums changed.');createCollection(d,input.value,ids);})){
          closeTools();notify('Created '+collection().name+'.');
        }
      };
    };
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(!toolsPanel.hidden||!$('collection-menu').hidden||!$('manage').hidden)){e.preventDefault();closeTools(true);}},true);
  $('manage').onsubmit=async e=>{e.preventDefault();const name=$('edit-name').value.trim(),year=$('edit-year').value||null;if(name&&await commit(d=>Object.assign(d.collections.find(c=>c.id===editing),{name,year})))$('manage').hidden=true;};
  $('close-manage').onclick=()=>{$('manage').hidden=true;};
  $('delete-list').onclick=()=>{$('confirm-delete').hidden=false;};
  $('delete-now').onclick=async()=>{if(await commit(d=>{
    if(d.reflections)d.reflections=d.reflections.filter(s=>s.cid!==editing);d.collections=d.collections.filter(c=>c.id!==editing);delete d.orders[editing];delete d.spatial[editing];
    if(!d.collections.length){const id=crypto.randomUUID();d.collections.push({id,userId:d.user.id,name:'My collection',year:null});d.orders[id]=[];}
    if(d.active===editing)d.active=d.collections[0].id;
  }))$('manage').hidden=true;};
  $('rank-nav').onclick=()=>selectCollection(state.active);
  $('lib-nav').onclick=()=>{closeTools();resetTools();library=true;mode='details';selected=state.library[0];document.querySelector('.rail').classList.remove('open');$('mobile-nav').setAttribute('aria-expanded','false');render();};
  $('mobile-nav').onclick=()=>{$('mobile-nav').setAttribute('aria-expanded',document.querySelector('.rail').classList.toggle('open'));};
  $('new').onclick=()=>{$('create').hidden=false;$('name').focus();};
  $('cancel').onclick=()=>{$('create').hidden=true;};
  $('create').onsubmit=async e=>{
    e.preventDefault();const name=$('name').value.trim();if(!name){$('name').focus();return;}
    resetTools();library=false;mode='details';
    if(await commit(draft=>createCollection(draft,name,[],$('year').value||null))){
      $('create').reset();$('create').hidden=true;document.querySelector('.rail').classList.remove('open');$('mobile-nav').setAttribute('aria-expanded','false');
    }
  };
  $('add').onclick=()=>{resetTools();mode='add';tab='Search';renderPanel();openPanel();};
  $('collapse').onclick=()=>{document.body.classList.remove('mobile-inspecting');const hidden=document.body.classList.toggle('hidden-panel');$('collapse').setAttribute('aria-label',hidden?'Expand panel':'Collapse panel');};
  $('rows').onclick=e=>{const row=e.target.closest('.row');if(row){selected=row.dataset.id;
    const visible=visibleRows();
    if(e.shiftKey&&visible.includes(anchor)){const a=visible.indexOf(anchor),b=visible.indexOf(selected);if(!e.ctrlKey&&!e.metaKey)marked.clear();visible.slice(Math.min(a,b),Math.max(a,b)+1).forEach(id=>marked.add(id));}
    else if(e.ctrlKey||e.metaKey){if(marked.has(selected))marked.delete(selected);else marked.add(selected);anchor=selected;}
    else{marked.clear();marked.add(selected);anchor=selected;}
    mode='details';resetTools();render();openPanel();}};
  $('rows').ondragstart=e=>{const row=e.target.closest('.row');if(library||!row||marked.size>1){e.preventDefault();return;}dragId=row.dataset.id;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';};
  const rows=$('rows');
  let frame=0, pointer, previousTime=0, indicator;
  function pointAt(row){
    if(indicator===row)return;
    indicator?.classList.remove('over','after');
    indicator=row;
    if(row){
      row.classList.add('over');
      row.classList.toggle('after',order().indexOf(dragId)<order().indexOf(row.dataset.id));
    }
  }
  function edgeSpeed(){
    const rect=rows.getBoundingClientRect(),top=Math.max(0,rect.top),bottom=Math.min(innerHeight,rect.bottom);
    if(!pointer||pointer.x<rect.left||pointer.x>=rect.right||pointer.y<top||pointer.y>=bottom)return 0;
    const zone=Math.min(72,(bottom-top)/2);
    const edge=pointer.y-top<zone?-(1-(pointer.y-top)/zone):Math.max(0,1-(bottom-pointer.y)/zone);
    return Math.sign(edge)*edge*edge*1200;
  }
  function stopScroll(){cancelAnimationFrame(frame);frame=0;previousTime=0;}
  function refreshTarget(){
    const row=document.elementFromPoint(pointer.x,pointer.y)?.closest('.row');
    pointAt(rows.contains(row)?row:null);
  }
  function scrollFrame(now){
    frame=0;
    const speed=edgeSpeed(),before=rows.scrollTop;
    if(!speed)return;
    const step=speed*Math.max(1,Math.min(40,now-previousTime))/1000;
    previousTime=now;
    rows.scrollTop+=Math.sign(step)*Math.max(1,Math.abs(step));
    refreshTarget();
    if(before!==rows.scrollTop)frame=requestAnimationFrame(scrollFrame);
  }
  function clearDrag(){stopScroll();pointAt(null);pointer=null;dragId=null;}
  rows.ondragover=e=>{
    if(!dragId)return;
    e.preventDefault();pointer={x:e.clientX,y:e.clientY};refreshTarget();
    if(!edgeSpeed())stopScroll();
    else if(!frame){previousTime=performance.now();frame=requestAnimationFrame(scrollFrame);}
  };
  rows.ondragleave=e=>{if(!rows.contains(e.relatedTarget)){stopScroll();pointer=null;pointAt(null);}};
  rows.ondrop=e=>{
    e.preventDefault();
    const id=dragId,target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.row');
    clearDrag();
    if(id&&target&&rows.contains(target)&&target.dataset.id!==id)
      commit(draft=>placeAtRank(draft,draft.active,id,order().indexOf(target.dataset.id)+1));
  };
  document.addEventListener('dragend',clearDrag,true);
  window.addEventListener('blur',clearDrag);
  $('panel').onsubmit=async e=>{
    e.preventDefault();
    if(e.target.id==='move'){const p=Number($('position').value);if(await commit(draft=>placeAtRank(draft,draft.active,selected,p)))notify('Moved to position '+p+'.');}
    if(e.target.id==='search'){query=$('query').value.trim();if(query)load('search',{q:query});}
    if(e.target.id==='manual'){
      const data=new FormData(e.target);
      const album={id:'manual:'+crypto.randomUUID()};
      for(const field of ['title','artist','year','image'])album[field]=data.get(field).trim();
      if(!album.title||!album.artist){notify('Enter an album title and artist.');return;}
      if(album.image){try{const url=new URL(album.image);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{notify('Use an HTTPS artwork URL without credentials.');return;}}
      let added;
      if(await commit(draft=>{added=insert(draft,[album]);}))notify(added?'Album added.':'This album is already here.');
    }
    if(e.target.id==='playlist'){
      const input=$('playlist-input').value.trim();
      const match=input.match(/^(?:https:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?playlist\/|spotify:playlist:)?([A-Za-z0-9]{22})(?:\?[^\s]*)?$/);
      if(match)load('playlist',{playlist:match[1]});else {message='Enter a Spotify playlist link or its 22-character ID.';renderPanel();}
    }
  };
  $('panel').onchange=e=>{if(e.target.id==='catalog'){const term=$('query').value;source=e.target.value;resetTools();query=term;renderTools();}};
  $('panel').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.tab){resetTools();tab=b.dataset.tab;renderPanel();}
    if(b.id==='saved-import')load('library');
    if(b.id==='more')load('search',{q:query},true);
    if(b.dataset.add){const a=results.find(a=>a.id===b.dataset.add)||state.albums[b.dataset.add];if(a)commit(draft=>insert(draft,[a]));}
    if(b.id==='remove')commit(draft=>draft.orders[draft.active].splice(order().indexOf(selected),1));
    if(b.id==='to-rank')commit(draft=>addAlbums(draft,draft.active,[draft.albums[selected]]));
  };
  watchStore(next=>{
    if(next.revision<=state.revision)return;
    state=next;
    if(!saving){resetTools();render();}
  });
  const requested=params.get('collection');
  if(requested && requested!==state.active && state.collections.some(c=>c.id===requested))
    await commit(draft=>{draft.active=requested;});
  render();
  if(params.get('collection')!==state.active&&state.collections.some(c=>c.id===params.get('collection')))selectCollection(params.get('collection'));
  if(params.has('spotify')||params.has('error')){
    const status=params.get('spotify');notify(status==='connected'?'Spotify connected.':status==='configuration'?'Spotify credentials are missing on the server.':'Spotify connection was cancelled or expired.');
    history.replaceState({},'',location.pathname);
    if(status==='connected'){$('add').click();setConnection(true);tab='Import';renderTools();}
  }
  document.addEventListener('click',event=>{
    if(!apiAvailable && event.target.closest('a[href^="/api/spotify-auth"]')){
      event.preventDefault();
      notify('Spotify sign-in needs the Vercel server. Local ranking is available here.');
    }
  });
  request({action:'status'}).then(data=>{setConnection(data.connected);if(mode==='add'&&tab==='Import')renderPanel();}).catch(()=>{apiAvailable=false;});
}
