const lower=value=>String(value??'').trim().toLowerCase();
const tags=a=>[a.genres,a.subgenres,a.genre,a.subgenre].flat().filter(v=>typeof v==='string'&&v);
export function matches(a,f,included){
  const year=a.originalYear||a.year, date=String(a.addedAt||'').slice(0,10), genres=tags(a);
  return lower(a.artist).includes(lower(f.artist)) && lower(a.title).includes(lower(f.title)) &&
    (!f.genre||genres.some(g=>lower(g).includes(lower(f.genre)))) &&
    (!f.from||Number(year)>=Number(f.from)) && (!f.to||year&&Number(year)<=Number(f.to)) &&
    (!f.date||date===f.date) && (!f.membership || included===(f.membership==='yes')) &&
    (!f.missing||({year:!year,genre:!genres.length,date:!date,artist:!a.artist||a.artist==='Unknown artist',title:!a.title})[f.missing]);
}
const fields={default:'Library order',title:'Album title',artist:'Artist',year:'Release year',releaseDate:'Release date',addedAt:'Date added'};
const collator=new Intl.Collator(undefined,{sensitivity:'base',numeric:true});
export function sortedLibrary(ids,albums,field,direction){
  if(!Object.hasOwn(fields,field)||field==='default')return ids;
  const value=a=>{
    const release=String(a.releaseDate||a.originalYear||a.year||'');
    if(field==='year')return String(a.originalYear||a.year||release).slice(0,4);
    if(field==='releaseDate')return /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(release)?release:'';
    if(field==='addedAt')return Number.isFinite(Date.parse(a.addedAt))?new Date(a.addedAt).toISOString():'';
    return String(a[field]||'');
  };
  const keys=new Map(ids.map(id=>[id,value(albums[id])]));
  return [...ids].sort((a,b)=>{
    const left=keys.get(a),right=keys.get(b);
    if(!left&&right)return 1;
    if(left&&!right)return -1;
    return (direction==='desc'?-1:1)*collator.compare(left,right)||
      collator.compare(albums[a].title,albums[b].title)||collator.compare(albums[a].artist,albums[b].artist)||collator.compare(a,b);
  });
}
export function libraryBrowser(){
  let target, picked=new Set(), filters={},page=0;
  return function mount(root,state,cid,add,inspect){
    if(target!==cid){target=cid;picked.clear();page=0;filters={};}
    const ranked=new Set(state.orders[cid]);
    for(const id of picked)if(ranked.has(id)||!state.albums[id])picked.delete(id);
    const ids=state.library;
    root.innerHTML='<div class="library-tools"><button type="button" class="filter-toggle" aria-expanded="false">Filter</button><label class="library-sort">Sort <select></select></label><button type="button" class="direction"></button></div><div class="filter-fields" hidden></div><p class="totals" role="status"></p><div class="batch"></div><div class="records"></div><div class="paging"></div>';
    const find=s=>root.querySelector(s);
    function control(text,parent,action){
      const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=action;parent.append(b);return b;
    }
    const sort=find('.library-sort select'),direction=find('.direction'),filter=find('.filter-toggle');
    for(const [key,label] of Object.entries(fields))sort.add(new Option(label,key));
    sort.value=localStorage.getItem('library.sort')||'default';
    if(!sort.value)sort.value='default';
    let order=localStorage.getItem('library.direction')==='desc'?'desc':'asc';
    filter.onclick=()=>{const fields=find('.filter-fields');fields.hidden=!fields.hidden;filter.setAttribute('aria-expanded',String(!fields.hidden));};
    function orderLabel(){
      direction.disabled=sort.value==='default';
      direction.textContent=order==='asc'?'Ascending ↑':'Descending ↓';
      direction.setAttribute('aria-label','Sort direction: '+direction.textContent);
    }
    sort.onchange=()=>{localStorage.setItem('library.sort',sort.value);page=0;orderLabel();draw();};
    direction.onclick=()=>{order=order==='asc'?'desc':'asc';localStorage.setItem('library.direction',order);page=0;orderLabel();draw();};
    orderLabel();
    for(const [key,label,type] of [['title','Album title','search'],['artist','Artist','search'],['genre','Genre / subgenre','search'],['from','Release year from','number'],['to','Release year through','number'],['date','Date added','date'],['membership','In collection',['Any','Included','Unranked']],['missing','Missing metadata',['Any','Year','Genre','Date','Artist','Title']]]){
      const l=document.createElement('label');l.textContent=label;
      const input=document.createElement(Array.isArray(type)?'select':'input');
      if(Array.isArray(type))type.forEach((v,i)=>input.add(new Option(v,i?(key==='membership'?(i===1?'yes':'no'):lower(v)):'')));else input.type=type;
      input.value=filters[key]||'';input.oninput=()=>{filters[key]=input.value;page=0;draw();};l.append(input);find('.filter-fields').append(l);
    }
    function draw(){
      const matching=sortedLibrary(ids.filter(id=>matches(state.albums[id],filters,ranked.has(id))),state.albums,sort.value,order);
      const pages=Math.max(1,Math.ceil(matching.length/30));page=Math.min(page,pages-1);
      const visible=matching.slice(page*30,page*30+30);
      const batch=find('.batch'),records=find('.records'),paging=find('.paging');
      batch.replaceChildren();records.replaceChildren();paging.replaceChildren();
      const totals=()=>{find('.totals').textContent=matching.length+' matching · '+picked.size+' selected';submit.disabled=!picked.size;};
      for(const [label,set] of [['Select page',visible],['Select all matches',matching]])control(label,batch,()=>{set.forEach(id=>{if(!ranked.has(id))picked.add(id);});draw();});
      control('Deselect all',batch,()=>{picked.clear();draw();});
      const submit=control('Add to '+state.collections.find(c=>c.id===cid).name,batch,async()=>{submit.disabled=true;if(await add([...picked]))picked.clear();if(batch.isConnected)draw();});
      for(const id of visible){
        const a=state.albums[id],row=document.createElement('label'),box=document.createElement('input');
        row.className='library-record';box.type='checkbox';box.checked=picked.has(id);box.disabled=ranked.has(id);
        box.onchange=()=>{if(box.checked)picked.add(id);else picked.delete(id);totals();};row.append(box);
        if(a.image){const img=document.createElement('img');img.loading='lazy';img.src=a.image;img.alt='';row.append(img);}
        const line=document.createElement('div'),copy=document.createElement('span');
        line.className='library-line';
        if(!a.image){const placeholder=document.createElement('span');placeholder.className='thumb';row.append(placeholder);}
        for(const [cls,text] of [['name',a.title],['artist',[a.artist,...tags(a)].filter(Boolean).join(' · ')]]){
          const span=document.createElement('span');span.className=cls;span.textContent=text;copy.append(span);
        }
        const date=document.createElement('small');date.className='date';date.textContent=[a.releaseDate||a.originalYear||a.year,ranked.has(id)?'Included':''].filter(Boolean).join(' · ');
        row.append(copy,date);line.append(row);records.append(line);
        if(inspect)control('Details',line,()=>inspect(id));
      }
      if(pages>1){control('Previous',paging,()=>{page--;draw();}).disabled=!page;paging.append(' '+(page+1)+' / '+pages+' ');control('Next',paging,()=>{page++;draw();}).disabled=page===pages-1;}
      totals();
    }
    draw();
  };
}
