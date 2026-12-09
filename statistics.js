import {readStore,watchStore,saveStore,appendLibrary,archivedReflection} from './store.js';
import {createCollection} from './collections.js';
import {cachedListings,resolveAlbum} from './playlist.js';
import {sourceRows,rangeRows,aggregate,representation,compare,reflectionStats,months,fraction} from './statistics-model.js';
import {el,button,select,bar,cover,percent} from './statistics-components.js';
// Install the shared offline shell without scanning the library for artwork.
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});

const $=id=>document.getElementById(id),view=$('view'),results=$('results'),notice=$('notice');
const sections=['Overview','Artists','Musical eras','Genres','Preferences','Release calendar','Collections','Reflection','Coverage'];
const fields={artist:'Artist credits',genres:'Genres',year:'Release years',decade:'Release decades',month:'Release months',pairs:'Genre pairings',country:'Release countries',tracks:'Track counts',duration:'Album runtime'};
const query=new URLSearchParams(location.search);
let source=query.get('library')?null:query.get('collection'),section='Overview',state,cache=new Map(),revision=0,loadToken=0;
let artistSort='count',minimum=1,dimension='genres',other,comparisonA,resultOrder,controller;
let pairMemo,historyToken=0,history=new Map(),sourceMemo=new Map(),filtered,base;
const message=text=>{notice.textContent=text;};
const countText=(n,total)=>n+' of '+total+' ('+percent(fraction(n,total))+')';
const display=(key,value)=>key==='pairs'?JSON.parse(value).join(' + '):key==='decade'?value+'s':String(value);
const byCount=(a,b)=>b.rows.length-a.rows.length||String(a.value).localeCompare(String(b.value));
const runtime=ms=>ms<60000?Math.round(ms/1000)+' sec':Math.floor(ms/3600000)+'h '+Math.floor(ms%3600000/60000)+'m';
function sourceData(cid){
  if(!sourceMemo.has(cid))sourceMemo.set(cid,aggregate(sourceRows(state,cid,cache)));
  return sourceMemo.get(cid);
}
function updateFilters(){
  base=sourceData(source);
  const range=$('range').value,custom=range==='custom'&&source!==null;
  $('bounds').hidden=!custom;$('range').disabled=source===null;
  const min=custom?Math.max(1,Number($('from').value)||1):1,max=custom?Math.max(1,Number($('to').value)||1):Number(range);
  filtered=source===null||range==='all'?base:aggregate(rangeRows(base.rows,min,max));
  render();
}
function navigate(name){
  section=name;$('scroll').scrollTop=0;render();
}
function block(title){const n=el('section',null,view,'block');el('h3',title,n);return n;}
function metric(root,label,value,detail){
  const n=el('div',null,root);el('strong',value,n,'metric');el('span',label,n);if(detail)el('small',' · '+detail,n);
}
function statsSummary(){
  const root=el('div',null,view,'metrics'),n=filtered.rows.length;
  metric(root,'Albums',n);metric(root,'Credited artists',filtered.groups.artist.size);metric(root,'Known genres',filtered.groups.genres.size);
  metric(root,'Release years',filtered.groups.year.size);metric(root,'Known tracks',filtered.known.tracks?filtered.tracks:'—',countText(filtered.known.tracks,n));
  metric(root,'Known runtime',filtered.known.duration?runtime(filtered.duration):'—',countText(filtered.known.duration,n));
  if(filtered===base){
    const summaries=[...(state.reflections||[]),...(state.reflectionIndex||[])].filter(s=>source===null||s.cid===source);
    if(summaries.every(s=>s.events||Number.isInteger(s.count)))metric(root,'Recorded comparisons',summaries.reduce((n,s)=>n+(s.events?.length??s.count),0),'session summaries');
  }
  if(source!==null&&n){
    const row=el('div',null,block('Highest ranked in range'),'covers');
    for(const r of filtered.rows.slice(0,6)){const b=button(row,'',()=>showResults([r],r.album.title));b.setAttribute('aria-label','#'+r.rank+' '+r.album.title);b.title=b.ariaLabel;cover(b,r.album);}
  }
}
function categories(root,key,groups,options={}){
  const total=filtered.rows.length;
  if(!groups.length){el('p','No matching albums with this metadata.',root);return;}
  const maximum=groups.reduce((max,g)=>Math.max(max,g.rows.length),1);
  for(const g of groups){
    const detail=g.rows.length+' · '+percent(fraction(g.rows.length,total))+(options.score&&g.mean!=null?' · score '+g.mean.toFixed(2):'');
    bar(root,display(key,g.value),[g.rows.length/maximum],detail,()=>showResults(g.rows,display(key,g.value)));
  }
}
function artists(full){
  const root=block('Artists'),groups=[...filtered.groups.artist.values()];
  el('p',groups.length+' distinct credit lines across '+filtered.known.artist+' credited albums. Collaborations count as their stored credit line.',root);
  if(full){
    el('p','Artist diversity: '+percent(fraction(groups.length,filtered.known.artist))+' distinct credits per credited album.',root);
    const controls=el('div',null,root,'controls');
    select(controls,'Sort',[['count','Albums per artist'],...(source!==null?[['score','Average rank score']]:[]),['name','Artist name']],artistSort,v=>{artistSort=v;render();});
    const input=el('input',null,el('label','Minimum albums ',controls));input.type='number';input.min=1;input.value=minimum;input.onchange=()=>{minimum=Math.max(1,+input.value||1);render();};
    if(source!==null)el('p','Average score uses original rank in the full collection. First is 1, last is 0, and a single-album collection scores 1. Select an artist to see their highest-ranked album first.',root);
  }
  groups.sort(full&&artistSort==='name'?(a,b)=>a.value.localeCompare(b.value):full&&artistSort==='score'&&source!==null?(a,b)=>b.mean-a.mean||byCount(a,b):byCount);
  categories(root,'artist',full?groups.filter(g=>g.rows.length>=minimum):groups.slice(0,5),{score:full});
  if(!full)button(root,'Explore artists',()=>navigate('Artists'));
}
function eras(full){
  if(full&&source!==null)el('p','Mean rank score uses each album’s original position in the full collection, from 1 at the top to 0 at the bottom.',view);
  for(const key of full?['decade','year']:['decade']){
    const root=block(fields[key]),groups=[...filtered.groups[key].values()].sort((a,b)=>a.value-b.value);
    const leaders=[...groups].sort(byCount),top=leaders[0];
    if(top)el('p','Most represented: '+leaders.filter(g=>g.rows.length===top.rows.length).map(g=>display(key,g.value)).join(', ')+' ('+top.rows.length+' each).',root);
    categories(root,key,groups,{score:full});
    el('small',(filtered.rows.length-filtered.known.year)+' unknown release years. Stored release dates may refer to an edition or a release group.',root);
    if(key==='year'&&groups.length)for(const [text,g] of [['Oldest known release year',groups[0]],['Newest known release year',groups.at(-1)]])
      button(root,text+' · '+g.value,()=>showResults(g.rows,text+' · '+g.value));
    if(!full)button(root,'Explore release years',()=>navigate('Musical eras'));
  }
}
function genres(full){
  const root=block('Genre distribution'),groups=[...filtered.groups.genres.values()].sort(byCount);
  el('p',groups.length+' distinct tags. Genre coverage: '+countText(filtered.known.genres,filtered.rows.length)+'. Percentages use all albums in range. Multiple tags per album can take the sum above 100%.',root);
  categories(root,'genres',full?groups:groups.slice(0,5));
  if(full)categories(block('Genres heard together'),'pairs',[...filtered.groups.pairs.values()].sort(byCount));
  else button(root,'Explore genres and pairings',()=>navigate('Genres'));
}
function calendar(){
  const root=block('Release calendar');el('p',(filtered.rows.length-filtered.known.month)+' albums excluded because their release month is unknown.',root);
  categories(root,'month',months.map(value=>filtered.groups.month.get(value)||{value,rows:[]}));
}
function preferences(full){
  const root=block('Representation and preference');
  if(source===null){el('p','Choose a ranked collection to explore its preferences.',root);return;}
  const subset=filtered===base?aggregate(base.rows.slice(0,10)):filtered;
  const suffix=filtered===base?'Top '+subset.rows.length:'Selected range';
  if(full)select(root,'Compare by',['genres','artist','decade','year'].map(k=>[k,fields[k]]),dimension,v=>{dimension=v;render();});
  el('p','Full collection ('+base.rows.length+') and '+suffix+' ('+subset.rows.length+'). '+fields[dimension]+' coverage: '+countText(base.known[dimension],base.rows.length)+' and '+countText(subset.known[dimension],subset.rows.length)+'. Small groups can change sharply with one album.',root);
  const groups=representation(base,subset,dimension);
  const lifted=groups.find(g=>g.difference>0&&g.b.length>=2);
  if(lifted)el('p',display(dimension,lifted.value)+' appears on '+percent(lifted.part)+' of '+suffix.toLowerCase()+' albums and '+percent(lifted.full)+' of the full collection.',root);
  for(const g of full?groups:groups.slice(0,3)){
    const diff=g.difference==null?'—':(100*g.difference).toFixed(1)+' pp';
    bar(root,display(dimension,g.value),[g.full,g.part],g.a.length+' · '+percent(g.full)+' / '+g.b.length+' · '+percent(g.part)+' / '+diff+' / '+(g.ratio==null?'—':g.ratio.toFixed(2)+'×'),()=>showResults(g.b,display(dimension,g.value)+' · '+suffix));
  }
  if(!full)button(root,'Explore preferences',()=>navigate('Preferences'));
}
function comparisons(full){
  const root=block('Collection overlap'),choices=state.collections.map(c=>[c.id,c.name]);
  if(choices.length<2){el('p','Two collections are needed for a comparison.',root);return;}
  const left=full&&choices.some(([id])=>id===comparisonA)?comparisonA:source??choices[0][0];
  const alternatives=choices.filter(([id])=>id!==left);
  const right=alternatives.some(([id])=>id===other)?other:alternatives[0][0];
  if(full){
    select(root,'Collection A',choices,left,id=>{comparisonA=id;render();});
    select(root,'Collection B',alternatives,right,id=>{other=id;render();});
  }
  const name=id=>state.collections.find(c=>c.id===id).name;
  const a=sourceData(left),b=sourceData(right);
  if(pairMemo?.a!==a||pairMemo?.b!==b)pairMemo={a,b,value:compare(a.rows,b.rows)};
  const c=pairMemo.value;
  el('p',name(left)+' ('+a.rows.length+') and '+name(right)+' ('+b.rows.length+') share '+c.shared.length+' albums. Jaccard overlap: '+percent(c.jaccard)+' of '+c.union+' distinct albums.',root);
  bar(root,'Shared albums',[c.inA,c.inB],percent(c.inA)+' of A / '+percent(c.inB)+' of B',()=>showResults(c.shared,'Shared albums'));
  if(!full){button(root,'Compare full collections',()=>navigate('Collections'));return;}
  for(const [label,rows] of [[name(left)+' only',c.onlyA],[name(right)+' only',c.onlyB]])button(root,label+' · '+rows.length,()=>showResults(rows,label));
  el('p','Spearman relative-order agreement: '+(c.rho==null?'insufficient overlap':c.rho.toFixed(3))+' across '+c.shared.length+' shared albums. Small overlaps provide limited evidence.',root);
  for(const [label,list] of [['Largest position differences',c.differences],['Closest positions',[...c.differences].reverse()]]){
    const panel=block(label);el('p','Position difference uses normalized ranks in the two full collections.',panel);
    for(const d of list.slice(0,10))bar(panel,d.row.album.title,[Math.abs(d.difference)],'#'+d.row.rank+' / #'+d.other.rank+' · '+d.difference.toFixed(2),()=>showResults([d.row],label));
  }
  for(const key of ['artist','genres','decade']){
    const panel=block(fields[key]+' across collections');
    for(const g of representation(a,b,key))bar(panel,display(key,g.value),[g.full,g.part],g.a.length+' · '+percent(g.full)+' / '+g.b.length+' · '+percent(g.part),()=>showResults(g.a.length?g.a:g.b,display(key,g.value)+(g.a.length?' · A':' · B')));
  }
}
function reflection(full){
  const root=block('Reflection history'),inScope=s=>source===null||s.cid===source;
  const active=(state.reflections||[]).filter(inScope),index=(state.reflectionIndex||[]).filter(inScope);
  const summaries=[...active,...index],completed=summaries.filter(s=>s.completed).length;
  const count=summaries.reduce((n,s)=>n+(s.events?.length??s.count??0),0);
  el('p',count+' recorded comparisons in session summaries · '+completed+' completed · '+(summaries.length-completed)+' without recorded completion. Summary counts cover whole sessions in this source.',root);
  if(!full){button(root,'Explore Reflection',()=>navigate('Reflection'));return;}
  const detail=el('div',null,root),token=++historyToken;
  async function inspect(){
    const records=await Promise.all(index.map(s=>{
      if(!history.has(s.id))history.set(s.id,archivedReflection(s.id).catch(()=>{history.delete(s.id);return null;}));
      return history.get(s.id);
    }));
    if(token!==historyToken||!detail.isConnected)return;
    const sessions=[...active,...records.filter(Boolean)],allowed=new Set(filtered.rows.map(r=>r.id));
    const stats=reflectionStats(sessions,allowed),c=stats.counts;
    el('p',(c.left+c.right)+' decisive preferences · '+c.same+' Same-Same but Different · '+c.skip+' skipped · '+stats.albums.size+' albums compared. Both albums must be in the selected range.',detail);
    if(records.some(r=>!r))el('p',records.filter(r=>!r).length+' historical session records unavailable.',detail);
    el('h3','Comparison frequency',detail);
    const byId=new Map(filtered.rows.map(r=>[r.id,r]));
    for(const [id,a] of [...stats.albums].sort((a,b)=>b[1].seen-a[1].seen)){
      const r=byId.get(id);bar(detail,r.album.title,[fraction(a.preferred,a.decisive)],a.seen+' appearances · preferred '+a.preferred+' of '+a.decisive+' decisive',()=>showResults([r],r.album.title));
    }
    const repeated=[...stats.pairings].filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]);
    if(repeated.length){
      el('h3','Revisited pairings',detail);
      for(const [key,n] of repeated.slice(0,20)){
        const rows=JSON.parse(key).map(id=>byId.get(id));
        button(detail,rows.map(r=>r.album.title).join(' / ')+' · '+n+' comparisons',()=>showResults(rows,'Revisited pairing'));
      }
    }
    el('h3','Recorded ranking movement',detail);
    for(const m of stats.moves.slice(0,20))el('p',byId.get(m.id).album.title+' · #'+m.from+' → #'+m.to+' · session '+m.session,detail);
    if(!stats.moves.length)el('p','No movement recorded between available session snapshots.',detail);
    for(const s of sessions){
      const details=el('details',null,detail);el('summary',(s.date||'Undated session')+' · '+(s.completed?'Completed':s.status)+' · '+s.events.length+' comparisons',details);
      details.ontoggle=()=>{if(!details.open||details.children.length>1)return;
        for(const e of s.events.filter(e=>e.pair.every(id=>allowed.has(id)))){
          const [a,b]=e.pair.map(id=>byId.get(id).album.title);
          el('p',a+' / '+b+' · '+({same:'Same-Same but Different',skip:'Skipped',left:'Preferred '+a,right:'Preferred '+b}[e.choice]),details);
        }
      };
    }
  }
  inspect().catch(e=>message(e.message));
}
function coverage(full){
  const root=block('Listening and metadata coverage'),n=filtered.rows.length;
  el('p','Runtime sums album lengths with complete track durations. Mood Garden records no playback history.',root);
  for(const k of ['artist','genres','year','month','country','tracks','duration']){
    const known=filtered.known[k];bar(root,fields[k],[fraction(known,n)],countText(known,n)+' · '+(n-known)+' missing',()=>showResults(filtered.rows.filter(r=>Array.isArray(r[k])?r[k].length:r[k]!=null),fields[k]+' available'));
  }
  if(!full){button(root,'Explore coverage',()=>navigate('Coverage'));return;}
  if(filtered.known.country)categories(block('Release countries'), 'country',[...filtered.groups.country.values()].sort(byCount));
  el('p','Look up missing track listings for this range using MusicBrainz. Only reliably identified editions contribute cached metadata. Genre, artist and date fields use existing library records.',root);
  if(controller){button(root,'Cancel lookup',()=>controller.abort());return;}
  const pending=filtered.rows.filter(r=>!cache.has(r.id));
  const start=button(root,'Find missing track listings · '+pending.length,async()=>{
    const task=new AbortController();controller=task;render();let done=0,unresolved=0;
    try{
      for(const r of pending){
        task.signal.throwIfAborted();message('Looking up '+r.album.title+' · '+done+' of '+pending.length);
        try{const match=await resolveAlbum(r.album,task.signal);if(match.confidence==='high'&&match.tracks)cache.set(r.id,match.tracks);else unresolved++;}
        catch(e){task.signal.throwIfAborted();unresolved++;}done++;
      }
    }catch(e){if(!task.signal.aborted)message(e.message);}
    finally{controller=null;sourceMemo.clear();updateFilters();message((task.signal.aborted?'Cancelled. ':'')+done+' albums processed · '+unresolved+' unresolved.');}
  });start.disabled=!pending.length;
}
function clearResults(){results.hidden=true;results.replaceChildren();}
function showResults(rows,title){
  resultOrder=rows.some(r=>r.rank!==null)?'rank':'source';
  function paint(){
    results.replaceChildren();results.hidden=false;el('h3',title+' · '+rows.length,results);
    const controls=el('div',null,results,'controls');
    select(controls,'Order',[['source','Source order'],...(rows[0]?.rank!=null?[['rank','Collection rank']]:[]),['title','Title'],['artist','Artist']],resultOrder,v=>{resultOrder=v;paint();});
    button(controls,'Clear results',()=>{clearResults();$('scroll').scrollTop=0;});
    const sorted=[...rows];
    if(resultOrder==='title'||resultOrder==='artist')sorted.sort((a,b)=>a.album[resultOrder].localeCompare(b.album[resultOrder]));
    if(resultOrder==='rank')sorted.sort((a,b)=>a.rank-b.rank);
    if(rows.length){
      const form=el('form',null,results,'controls'),input=el('input',null,el('label','New collection ',form));input.required=true;
      const create=el('button','Create collection',form);create.type='submit';
      const ids=rows[0].rank==null?sorted.map(r=>r.id):[...rows].sort((a,b)=>a.rank-b.rank).map(r=>r.id);
      form.onsubmit=e=>{e.preventDefault();save(d=>{createCollection(d,input.value,ids);},'Collection created.');};
      const target=select(form,'Existing collection',state.collections.map(c=>[c.id,c.name]),state.collections[0].id,()=>{});
      button(form,'Add albums',()=>save(d=>appendLibrary(d,target.value,ids),'Albums added. Existing members kept their positions.'));
    }
    for(const r of sorted){
      const row=el('div',null,results,'albumrow');if(r.rank!=null)el('small','#'+r.rank,row);cover(row,r.album);
      const label=el('div',r.album.title,row);el('small',[r.album.artist,r.year].filter(Boolean).join(' · '),label);
    }
  }
  paint();results.focus();results.scrollIntoView({block:'start'});
}
async function save(edit,text){
  try{const draft=structuredClone(state);edit(draft);const next=await saveStore(draft);await accept(next);message(text);}
  catch(e){message(e.message);}
}
function render(){
  if(!filtered)return;
  historyToken++;clearResults();view.replaceChildren();message('');
  for(const b of $('sections').children){if(b.textContent===section)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  const name=source===null?'Album Library':state.collections.find(c=>c.id===source)?.name;
  el('small',section==='Overview'?'Statistics · Overview':name,view);el('h2',section==='Overview'?name:section,view);
  const screens={'Artists':artists,'Musical eras':eras,'Genres':genres,'Preferences':preferences,'Release calendar':calendar,'Collections':comparisons,'Reflection':reflection,'Coverage':coverage};
  if(section!=='Overview'){screens[section](true);return;}
  statsSummary();eras(false);artists(false);genres(false);preferences(false);calendar();comparisons(false);reflection(false);coverage(false);
}
async function accept(next){
  if(next.revision===revision&&state&&state.epoch===next.epoch)return;
  controller?.abort();
  const token=++loadToken;
  let listings;
  try{listings=await cachedListings(Object.values(next.albums));}catch{listings=new Map();}
  if(token!==loadToken)return;
  state=next;cache=listings;revision=next.revision;history.clear();sourceMemo.clear();
  if(source!==null&&!state.collections.some(c=>c.id===source))source=state.active;
  $('source').replaceChildren(new Option('Entire Album Library',''));
  for(const c of state.collections)$('source').add(new Option(c.name,c.id));
  $('source').value=source??'';updateFilters();syncLinks();
}
function syncLinks(){
  const suffix=source===null?'':'?collection='+encodeURIComponent(source);
  for(const a of document.querySelectorAll('.mast nav a:not([aria-current])'))a.href=a.getAttribute('href').split('?')[0]+suffix;
}
for(const name of sections)button($('sections'),name,()=>navigate(name));
$('source').onchange=()=>{controller?.abort();source=$('source').value||null;if(source===null&&artistSort==='score')artistSort='count';comparisonA=null;updateFilters();syncLinks();};
for(const id of ['range','from','to'])$(id).onchange=()=>{controller?.abort();updateFilters();};
async function start(){await accept(await readStore());watchStore(next=>accept(next).catch(e=>message(e.message)));}
start().catch(e=>{message('Statistics could not open your archive. '+e.message);});
