// Providers return the same album representation consumed by the local archive.
const quote = term => '"' + term.replace(/["\\]/g, '\\$&') + '"';

async function musicBrainz(query, offset) {
  const terms = query.trim().split(/\s+/).map(term => {
    const literal = quote(term);
    return '(releasegroup:' + literal + ' OR artist:' + literal + ')';
  });
  const params = new URLSearchParams({query:terms.join(' AND ') + ' AND (primarytype:album OR primarytype:ep)',fmt:'json',limit:'12',offset});
  const response = await fetch('https://musicbrainz.org/ws/2/release-group/?' + params, {
    credentials:'omit', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw Error('MusicBrainz is busy. Try again shortly or choose Manual.');
  const data = await response.json();
  const groups = data['release-groups'];
  const albums = groups.map(g => ({
    id:'musicbrainz:' + g.id, title:g.title,
    musicBrainzGroupId:g.id, originalReleaseDate:g['first-release-date']||'', releaseDateSource:'MusicBrainz release group',
    releaseType:g['primary-type']||'',
    artist:(g['artist-credit'] || []).map(c => (c.name || c.artist?.name || '') + (c.joinphrase || '')).join('') || 'Unknown artist',
    genres:(g.genres||[]).map(tag=>tag.name).filter(Boolean),
    releaseDate:g['first-release-date'] || '',
    year:g['first-release-date']?.slice(0,4) || '',
    image:'https://coverartarchive.org/release-group/' + g.id + '/front-250'
  }));
  const next = Number(offset) + groups.length;
  return {albums,nextOffset:groups.length && next < data.count ? next : null};
}

export const providers = {
  musicbrainz: {name:'MusicBrainz', search:musicBrainz},
  spotify: {name:'Spotify', search:(q,offset,request) => request({action:'search',q,offset})}
};
