import {readStore, saveStore, validateArchive} from './store.js';

const field = document.getElementById('backup-file');
const status = document.getElementById('backup-status');
const actions = document.getElementById('restore-actions');
let staged;
let selection = 0;

function reset() {
  selection++;
  staged = null;
  actions.hidden = true;
  field.value = '';
}

document.getElementById('export-backup').onclick = async () => {
  try {
    const archive = await readStore();
    delete archive.history;
    archive.camera=JSON.parse(localStorage.getItem('mood-garden.camera')||'null');
    const blob = new Blob([JSON.stringify(archive, null, 2)], {type:'application/json'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'mood-garden-' + new Date().toISOString().slice(0,10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    status.textContent = 'Exported your archive.';
  } catch {status.textContent = 'The archive could not be exported.';}
};
field.onchange = async () => {
  staged = null;
  actions.hidden = true;
  const seq = ++selection;
  const file = field.files[0];
  if (!file) return;
  try {
    const archive = validateArchive(JSON.parse(await file.text()));
    const current = await readStore();
    if (seq !== selection) return;
    staged = {...archive, revision:current.revision};
    status.textContent = 'Replace this device’s archive with ' + archive.collections.length +
      ' collection(s) and ' + Object.keys(archive.albums).length + ' album(s) from this file?';
    actions.hidden = false;
  } catch (error) {
    if (seq === selection) status.textContent = error instanceof SyntaxError ? 'Choose a valid Mood Garden JSON backup.' : error.message;
  }
};
document.getElementById('cancel-restore').onclick = () => {reset();status.textContent = 'Import cancelled.';};
document.getElementById('restore').onclick = async () => {
  if (!staged) return;
  const archive = staged;
  reset();
  try {
    const {camera,...data}=archive;
    await saveStore(data,{replace:true});
    if(camera && [camera.x,camera.y,camera.z].every(Number.isFinite) && camera.z>0 && data.collections.some(c=>c.id===camera.cid))
      localStorage.setItem('mood-garden.camera',JSON.stringify(camera));
    else localStorage.removeItem('mood-garden.camera');
    status.textContent = 'Restored your collections and ranking order.';
  } catch (error) {
    status.textContent = error.name === 'VersionError' ? 'Your archive changed. Choose the file again to review the import.' : 'Restore failed. Your local archive is intact.';
  }
};
