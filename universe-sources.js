import {providers} from './metadata.js';
import {addAlbums,resolveAlbumId} from './store.js';

export function albumPicker(getState, edit) {
  const el=id=>document.getElementById(id);
  let results=[], sequence=0, previousCollection;
  function refresh(){
    const {archive,cid}=getState();
    if(!archive || !cid)return;
    if(previousCollection!==cid){sequence++;results=[];el('source-status').textContent='';}
    previousCollection=cid;
    const ranked=new Set(archive.orders[cid]);
    const available=Object.values(archive.albums).filter(a=>!ranked.has(a.id));
    el('available').replaceChildren(...available.map(a=>new Option(a.title+' · '+a.artist,a.id)));
    if(!available.length)el('available').append(new Option('No unranked albums',''));
    el('append').disabled=!available.length;
    el('matches').replaceChildren(...results.map(a=>{
      const b=document.createElement('button');
      b.textContent=a.title+' · '+a.artist+' '+a.year;
      b.disabled=ranked.has(resolveAlbumId(archive,a));
      b.onclick=()=>add(a);
      return b;
    }));
  }
  async function add(album){
    let count=0;
    if(await edit((draft,cid)=>{count=addAlbums(draft,cid,[album]);})){
      el('source-status').textContent=count?'Added '+album.title+'.':'Already in this collection.';
      return true;
    }
    return false;
  }
  el('add-record').onclick=()=>{
    const panel=el('sources');
    panel.hidden=!panel.hidden;
    el('add-record').setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden){refresh();el('catalog-term').focus();}
  };
  el('append').onclick=()=>{const a=getState().archive.albums[el('available').value];if(a)add(a);};
  el('catalog-form').onsubmit=async e=>{
    e.preventDefault();
    const term=el('catalog-term').value.trim(), ticket=++sequence;
    if(!term)return;
    el('source-status').textContent='Searching…';
    try{
      const page=await providers.musicbrainz.search(term,0);
      if(ticket!==sequence)return;
      results=page.albums;refresh();
      el('source-status').textContent=results.length?'Choose an album to add.':'No matches found.';
    }catch{if(ticket===sequence)el('source-status').textContent='Search unavailable. Add an album manually or from your archive.';}
  };
  el('entry-form').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget, data=new FormData(form);
    const title=data.get('title').trim(), artist=data.get('artist').trim();
    if(title&&artist&&await add({id:'manual:'+crypto.randomUUID(),title,artist,year:data.get('year'),image:''}))form.reset();
  };
  return refresh;
}
