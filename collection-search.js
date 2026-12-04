export function matchesCollection(album, query) {
  const text = [album.title, album.artist, album.year, album.originalYear,album.genre,album.genres,album.subgenre,album.subgenres].flat().join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(term => text.includes(term));
}

export function collectionSearch(refresh) {
  const button=document.getElementById('find-toggle'), panel=document.getElementById('find-panel');
  const input=document.getElementById('find-term');
  function toggle(open) {
    panel.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
    if(open) input.focus();
    else {input.value='';refresh();button.focus();}
  }
  button.onclick=()=>toggle(panel.hidden);
  document.getElementById('find-close').onclick=()=>toggle(false);
  panel.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();toggle(false);}};
  input.oninput=refresh;
}
