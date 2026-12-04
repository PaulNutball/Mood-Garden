import {readStore, watchStore} from './store.js';

async function prepareOfflineArchive() {
  if (!('serviceWorker' in navigator) || !isSecureContext) {
    setStatus('Offline setup unavailable');
    return;
  }
  setStatus('Preparing offline access');
  const installation = await navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'});
  if (!installation.active) {
    const firstWorker = installation.installing || installation.waiting;
    if (!firstWorker) throw new Error('Offline shell installation failed.');
    await new Promise((resolve, reject) => {
      const check = () => {
        if (firstWorker.state === 'redundant') reject(new Error('Offline shell installation failed.'));
        if (firstWorker.state === 'activated') resolve();
      };
      firstWorker.addEventListener('statechange', check);
      check();
    });
  }
  const registration = await navigator.serviceWorker.ready;
  setStatus('Offline ready');
  // The first open page might not have a controller yet.
  const worker = () => navigator.serviceWorker.controller || registration.active;
  let requested = new Set();
  function cacheArtwork(state) {
    if (!state || !worker() || !navigator.onLine) return;
    const urls = [];
    for (const {image} of Object.values(state.albums)) {
      if (!image || requested.has(image)) continue;
      requested.add(image);
      urls.push(new URL(image, document.baseURI).href);
    }
    if (urls.length) worker().postMessage({type: 'SAVE_ARTWORK', urls});
  }
  async function refresh() {
    requested.clear();
    cacheArtwork(await readStore());
  }
  watchStore(cacheArtwork);
  window.addEventListener('online', () => refresh().catch(() => {}));
  navigator.serviceWorker.addEventListener('controllerchange', () => refresh().catch(() => {}));
  await refresh();
}

function setStatus(text) {
  const label = document.getElementById('offline-status');
  if (label) label.textContent = text;
}

prepareOfflineArchive().catch(() => setStatus('Offline setup unavailable'));
