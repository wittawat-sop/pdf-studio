import { extractRanges, splitEvery, reorderPages } from '../lib/split.js';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop, parseRanges, parsePageList } from './common.js';
import './i18n.js';

initTheme();

const drop = document.getElementById('drop');
const fileInfo = document.getElementById('fileInfo');
const modes = document.getElementById('modes');
const runBtn = document.getElementById('run');
const resultEl = document.getElementById('result');

const state = { bytes: null, name: 'document.pdf', pages: 0 };

function currentMode() {
  return modes.querySelector('input:checked').value;
}

function syncModePanels() {
  const mode = currentMode();
  document.getElementById('optRanges').hidden = mode !== 'ranges';
  document.getElementById('optEvery').hidden = mode !== 'every';
  document.getElementById('optReorder').hidden = mode !== 'reorder';
}

modes.querySelectorAll('input').forEach((input) => {
  input.addEventListener('change', () => {
    modes.querySelectorAll('label').forEach((label) => {
      label.classList.toggle('on', label.querySelector('input').checked);
    });
    syncModePanels();
  });
});

function updateRun() {
  runBtn.disabled = !state.bytes;
  runBtn.textContent = state.bytes ? `แยกไฟล์ (${state.pages} หน้า)` : 'แยกไฟล์';
}

async function addFile(fileList) {
  const file = fileList[0];
  if (!file) return;
  try {
    state.bytes = await readFileAsBytes(file);
    state.name = file.name;
    state.pages = await countPages(state.bytes);
    fileInfo.textContent = `${file.name} · ${formatBytes(file.size)} · ${state.pages} หน้า`;
    toast(`โหลด ${file.name} สำเร็จ`);
  } catch {
    toast('อ่านไฟล์ไม่สำเร็จ — อาจเป็นไฟล์ถูกเข้ารหัส', 'err');
    state.bytes = null;
    fileInfo.textContent = '';
  }
  updateRun();
}

async function countPages(bytes) {
  const { PDFDocument } = await import('pdf-lib');
  return (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
}

function renderParts(parts) {
  resultEl.hidden = false;
  resultEl.innerHTML = '';
  parts.forEach((part, i) => {
    const row = document.createElement('div');
    row.className = 'part';
    row.innerHTML = '<span style="margin:0;">📄</span><span class="pname"></span><span class="psize"></span>';
    row.querySelector('.pname').textContent = part.name;
    row.querySelector('.psize').textContent = formatBytes(part.bytes.length);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'ดาวน์โหลด';
    btn.addEventListener('click', () => download(part.bytes, part.name));
    row.appendChild(btn);
    resultEl.appendChild(row);
  });
  const note = document.createElement('div');
  note.className = 'note';
  note.textContent = `ทั้งหมด ${parts.length} ไฟล์ · ${formatBytes(parts.reduce((s, p) => s + p.bytes.length, 0))}`;
  resultEl.appendChild(note);
}

function baseName() {
  return state.name.replace(/\.pdf$/i, '') || 'document';
}

async function run() {
  if (!state.bytes) return;
  runBtn.disabled = true;
  runBtn.textContent = 'กำลังแยก…';
  resultEl.innerHTML = '';
  try {
    const mode = currentMode();
    let parts;

    if (mode === 'ranges') {
      const ranges = parseRanges(document.getElementById('rangesInput').value, state.pages);
      const combine = document.getElementById('combine').checked;
      const out = await extractRanges(state.bytes, ranges, { combine });
      if (combine) {
        parts = [{ name: `${baseName()}_combined.pdf`, bytes: out[0] }];
      } else {
        parts = out.map((bytes, i) => ({
          name: `${baseName()}_part-${String(i + 1).padStart(2, '0')}.pdf`,
          bytes,
        }));
      }
    } else if (mode === 'every') {
      const n = Number(document.getElementById('everyInput').value);
      if (!Number.isInteger(n) || n < 1) throw new Error('จำนวนหน้าต่อไฟล์ต้องเป็นจำนวนเต็ม ≥ 1');
      const out = await splitEvery(state.bytes, n);
      parts = out.map((bytes, i) => ({
        name: `${baseName()}_${String(i + 1).padStart(2, '0')}.pdf`,
        bytes,
      }));
    } else {
      const order = parsePageList(document.getElementById('reorderInput').value, state.pages);
      const out = await reorderPages(state.bytes, order);
      parts = [{ name: `${baseName()}_reordered.pdf`, bytes: out }];
    }

    renderParts(parts);
    toast('แยกเสร็จแล้ว');
  } catch (err) {
    toast(err?.message ?? String(err), 'err');
  } finally {
    updateRun();
  }
}

bindDrop(drop, { onFiles: addFile });
runBtn.addEventListener('click', run);
syncModePanels();
updateRun();