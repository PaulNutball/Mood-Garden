globalThis.MOOD_GARDEN_VERSION = '0.1.9';
if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-release]').forEach(node => {
    node.textContent = 'ALPHA ' + globalThis.MOOD_GARDEN_VERSION;
  });
}
