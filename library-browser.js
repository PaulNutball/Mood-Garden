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
export function libraryBrowser(){
  let target, picked=new Set(), filters={},page=0;
  return function mount(root,state,cid,add,inspect){
    if(target!==cid){target=cid;picked.clear();page=0;filters={};}
    const ranked=new Set(state.orders[cid]);
    for(const id of picked)if(ranked.has(id)||!state.albums[id])picked.delete(id);
    const ids=state.library;
    root.innerHTML='<details><summary>Filter library</summary><div class="filter-fields"></div></details><p class="totals" role="status"></p><div class="batch"></div><div class="records"></div><div class="paging"></div>';
    const find=s=>root.querySelector(s);
    function control(text,parent,action){
      const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=action;parent.append(b);return b;
    }
    for(const [key,label,type] of [['title','Album title','search'],['artist','Artist','search'],['genre','Genre / subgenre','search'],['from','Release year from','number'],['to','Release year through','number'],['date','Date added','date'],['membership','In collection',['Any','Included','Unranked']],['missing','Missing metadata',['Any','Year','Genre','Date','Artist','Title']]]){
      const l=document.createElement('label');l.textContent=label;
      const input=document.createElement(Array.isArray(type)?'select':'input');
      if(Array.isArray(type))type.forEach((v,i)=>input.add(new Option(v,i?(key==='membership'?(i===1?'yes':'no'):lower(v)):'')));else input.type=type;
      input.value=filters[key]||'';input.oninput=()=>{filters[key]=input.value;page=0;draw();};l.append(input);find('.filter-fields').append(l);
    }
    function draw(){
      const matching=ids.filter(id=>matches(state.albums[id],filters,ranked.has(id)));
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
        row.append(document.createTextNode([a.title,a.artist,a.originalYear||a.year,...tags(a),ranked.has(id)?'Included':''].filter(Boolean).join(' · ')));records.append(row);if(inspect)control('Details',records,()=>inspect(id));
      }
      if(pages>1){control('Previous',paging,()=>{page--;draw();}).disabled=!page;paging.append(' '+(page+1)+' / '+pages+' ');control('Next',paging,()=>{page++;draw();}).disabled=page===pages-1;}
      totals();
    }
    draw();
  };
}
