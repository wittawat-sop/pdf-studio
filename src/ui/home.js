import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import './i18n.js';

initTheme();

document.querySelectorAll('.tile[data-href]').forEach((tile) => {
  tile.addEventListener('click', () => { location.href = tile.dataset.href; });
});

document.querySelectorAll('.tile[data-soon]').forEach((tile) => {
  tile.addEventListener('click', () => toast('เร็ว ๆ นี้ — หน้านี้ยังไม่ถูกสร้าง', 'err'));
});

// Home drop zone: convenience entry into the merge tool.
const homeDrop = document.getElementById('homeDrop');
if (homeDrop) {
  bindDrop(homeDrop, { onFiles: () => { location.href = './merge.html'; } });
}