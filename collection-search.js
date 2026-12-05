export function matchesCollection(album, query) {
  const text = [album.title, album.artist, album.year, album.originalYear,album.genre,album.genres,album.subgenre,album.subgenres].flat().join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(term => text.includes(term));
}

export function collectionSearch(refresh) {
  const input=document.getElementById('find-term'), clear=document.getElementById('find-close');
  input.oninput=()=>{clear.hidden=!input.value;refresh();};
  clear.onclick=()=>{input.value='';input.oninput();input.focus();};
  input.onkeydown=e=>{if(e.key==='Escape')clear.click();};
}
