import { randomBytes, timingSafeEqual } from 'node:crypto';

const endpoint = 'https://api.spotify.com/v1';
const cookie = (key, value, seconds) =>
  `mg_${key}=${value}; Path=/api/spotify-auth; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;
const cleanAlbum = a => ({
  id: 'spotify:' + a.id, title: a.name, artist: a.artists.map(a => a.name).join(', '),
  preview: a.preview_url || a.tracks?.items?.find(track=>track.preview_url)?.preview_url || '',
  trackCount: a.total_tracks || undefined,
  releaseDateSource:'Spotify edition',
  editionReleaseDate:a.release_date?.slice(0,{year:4,month:7,day:10}[a.release_date_precision]||10)||'',
  runtimeMs:a.tracks?.items?.length===a.total_tracks&&a.total_tracks>0&&a.tracks.items.every(t=>t.duration_ms>0)?a.tracks.items.reduce((sum,t)=>sum+t.duration_ms,0):undefined,
  releaseType: a.album_type === 'single' && a.total_tracks > 1 ? undefined : a.album_type,
  genres: Array.isArray(a.genres) ? a.genres : [],
  releaseDate: a.release_date?.slice(0, {year:4,month:7,day:10}[a.release_date_precision] || 10) || '', year: a.release_date?.slice(0, 4) || '', image: a.images?.[0]?.url || ''
});

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).end();
  const {action, code, state, view, q, playlist, offset = '0'} = req.query;
  const client = process.env.SPOTIFY_CLIENT_ID;
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  const redirect = process.env.SPOTIFY_REDIRECT_URI || 'https://mood-garden-alpha.vercel.app/';
  const cookies = Object.fromEntries((req.headers.cookie || '').split(/; */).map(x => {
    const at = x.indexOf('=');
    return [x.slice(0, at), x.slice(at + 1)];
  }));
  try {
    if (action === 'status') return res.json({connected: Boolean(cookies.mg_access)});
    if (action === 'start') {
      if (!client || !secret) return res.redirect(302, '/?spotify=configuration');
      const nonce = randomBytes(24).toString('hex');
      res.setHeader('Set-Cookie', [cookie('state', nonce, 600), cookie('return', view === 'universe' ? 'universe' : 'rankings', 600)]);
      const params = new URLSearchParams({client_id: client, response_type: 'code', redirect_uri: redirect,
        scope: 'user-library-read playlist-read-private playlist-read-collaborative', state: nonce});
      return res.redirect(302, 'https://accounts.spotify.com/authorize?' + params);
    }
    if (action === 'callback') {
      if (!code || typeof state !== 'string' || !/^[a-f0-9]{48}$/.test(state) ||
          !/^[a-f0-9]{48}$/.test(cookies.mg_state || '') ||
          !timingSafeEqual(Buffer.from(state), Buffer.from(cookies.mg_state))) return res.redirect(302, '/?spotify=failed');
      const exchange = await fetch('https://accounts.spotify.com/api/token', {
        method:'POST', headers:{Authorization:'Basic '+Buffer.from(client+':'+secret).toString('base64'),
          'Content-Type':'application/x-www-form-urlencoded'},
        body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:redirect})
      });
      if (!exchange.ok) return res.redirect(302, '/?spotify=failed');
      const token = await exchange.json();
      res.setHeader('Set-Cookie', [cookie('access', token.access_token, token.expires_in), cookie('state','',0),cookie('return','',0)]);
      return res.redirect(302,cookies.mg_return==='universe' ? '/cosmos.html?connected=1' : '/?spotify=connected');
    }
    if (!cookies.mg_access) return res.status(401).json({error:'Connect Spotify to continue.'});
    if (!/^\d{1,7}$/.test(offset)) return res.status(400).json({error:'Invalid page.'});
    let path;
    if (action === 'library') path = '/me/albums?limit=50&offset='+offset;
    else if (action === 'search' && typeof q === 'string' && q.trim()) path = '/search?'+new URLSearchParams({q:q.slice(0,200),type:'album',limit:'10',offset});
    else if (action === 'playlist' && /^[A-Za-z0-9]{22}$/.test(playlist)) path = '/playlists/'+playlist+'/items?limit=50&offset='+offset;
    else return res.status(400).json({error:'Invalid Spotify request.'});
    const result = await fetch(endpoint+path, {headers:{Authorization:'Bearer '+cookies.mg_access}});
    if (!result.ok) {
      if (result.status===401) res.setHeader('Set-Cookie',cookie('access','',0));
      return res.status(result.status).json({error:result.status===401?'Reconnect Spotify to continue.':result.status===429?'Spotify is busy. Try again later.':'Spotify could not open this source. Check your account and playlist access.'});
    }
    const data = await result.json();
    const page = action==='search' ? data.albums : data;
    const albums = page.items.map(i=>action==='search'?i:action==='playlist'?(i.item||i.track)?.album:i.album)
      .filter(a=>a?.id && a.name && Array.isArray(a.artists)).map(cleanAlbum);
    return res.json({albums,nextOffset:page.next ? Number(offset)+page.items.length : null});
  } catch {return res.status(502).json({error:'Spotify is unavailable. Please try again.'});}
}
