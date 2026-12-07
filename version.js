globalThis.MOOD_GARDEN_VERSION = '0.1.12';
if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-release]').forEach(node => {
    node.textContent = 'ALPHA ' + globalThis.MOOD_GARDEN_VERSION;
  });
}
