/* Change RELEASE whenever a shell asset changes. A new shell takes over together
   when the previous version's windows have closed. Album artwork outlives it. */
importScripts('./version.js');
const RELEASE = self.MOOD_GARDEN_VERSION + '-design-preview';
const scope = self.registration.scope;
const cachePrefix = 'mood-garden:' + new URL(scope).pathname + ':';
const shellPrefix = cachePrefix + 'shell:';
const shellName = shellPrefix + RELEASE;
const artworkName = cachePrefix + 'artwork';
const shellFiles = [
  'statistics-charts.js','dashboard-layout.js','statistics-enrichment.js','statistics-dashboard.js','statistics-datasets.js','assets/vendor/d3-hierarchy.min.js','statistics.html','statistics.js','statistics-model.js','statistics-components.js','statistics.css',
  'collections.js','export-panel.js','playlist.js','shell.css','reflection-scene.js','reflection.html','reflection.css','reflection.js','live-reflection.js','reflection-engine.js','bracket.js','placement.js','results.js','preference-graph.js','index.html', 'rankings.css', 'workspace.js', 'store.js', 'demo.js', 'metadata.js',
  'assets/newsreader.woff2', 'version.js', 'collection-search.js', 'portability.js', 'backup.js', 'library-browser.js', 'universe.html', 'universe.css', 'universe.js', 'universe-layout.js', 'universe-sources.js',
  'cosmos.html', 'manifest.webmanifest', 'register.js', 'assets/icon-192.png', 'assets/icon-512.png',
  ...['copper-hour', 'blue-static', 'velvet-receiver', 'moss-index', 'glass-tide',
      'soft-geometry', 'night-transit', 'still-weather'].map(name => 'assets/' + name + '.jpg')
];
const absolute = path => new URL(path, scope).href;
const shellURLs = new Set(shellFiles.map(absolute));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const shell = await caches.open(shellName);
    await shell.addAll([...shellURLs].map(url => new Request(url, {cache: 'reload'})));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(shellPrefix) && name !== shellName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function privateURL(url) {
  return /(?:^|\/)api(?:\/|$)/i.test(url.pathname) ||
    ['code','state','error','connected','spotify','token','access_token','refresh_token']
      .some(key => url.searchParams.has(key));
}

function artworkURL(input) {
  try {
    const url = new URL(input);
    const local = url.origin === self.location.origin;
    if ((url.protocol === 'https:' || (local && url.protocol === 'http:')) &&
        !url.username && !url.password && !privateURL(url) && !shellURLs.has(url.href)) return url.href;
  } catch { /* Ignore incomplete artwork URLs from a provider. */ }
  return null;
}

// Keep artwork downloads separate from the atomic shell installation. A missing
// cover or a device at its quota should never disable offline ranking.
const pending = new Set();
let downloading;
async function drainArtwork() {
  const cache = await caches.open(artworkName);
  async function next() {
    while (pending.size) {
      const url = pending.values().next().value;
      pending.delete(url);
      try {
        if (await cache.match(url)) continue;
        const options = {credentials: 'omit', referrerPolicy: 'no-referrer'};
        let response;
        try {response = await fetch(url, {...options, mode:'cors'});}
        catch {response = await fetch(url, {...options, mode:'no-cors'});}
        if (response.type === 'opaque' || (response.ok && response.headers.get('content-type')?.startsWith('image/'))) {
          await cache.put(url, response);
        }
      } catch { /* Retry on the next launch or reconnection. */ }
    }
  }
  await Promise.all([next(), next()]);
}
self.addEventListener('message', event => {
  if (event.data?.type !== 'SAVE_ARTWORK' || !Array.isArray(event.data.urls)) return;
  for (const input of event.data.urls) {
    const url = artworkURL(input);
    if (url) pending.add(url);
  }
  if (!downloading) downloading = drainArtwork().finally(() => {downloading = null;});
  event.waitUntil(downloading);
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (privateURL(url)) return;
  if (request.destination === 'image' && artworkURL(url.href)) {
    event.respondWith((async () => {
      const saved = await caches.match(request.url, {cacheName:artworkName});
      // An opaque image can only be replayed to a no-cors request.
      if (saved && (saved.type !== 'opaque' || request.mode === 'no-cors')) return saved;
      return fetch(request);
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;
  const file = url.pathname === new URL(scope).pathname ? absolute('index.html') : url.origin + url.pathname;
  if (!shellURLs.has(file)) return;
  event.respondWith((async () => {
    const saved = await caches.match(file, {cacheName:shellName});
    return saved || fetch(request);
  })());
});
