import { PDFDocument } from 'pdf-lib';
import { mergePdfs } from '../lib/merge.js';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import './i18n.js';

initTheme();

const drop = document.getElementById('drop');
const rowsEl = document.getElementById('rows');
const fileHead = document.getElementById('fileHead');
const orderSel = document.getElementById('order');
const blankCb = document.getElementById('blank');
const outName = document.getElementById('outName');
const runBtn = document.getElementById('run');
const resultEl = document.getElementById('result');

const state = { files: [], outBytes: null, dragIdx: -1 };

function updateHead() {
  const n = state.files.length;
  fileHead.textContent = n === 0 ? 'ไฟล์ · ยังไม่มีไฟล์' : `ไฟล์ · ${n} ไฟล์`;
  runBtn.disabled = n < 2;
  runBtn.textContent = n < 2 ? 'รวมไฟล์' : `รวม ${n} ไฟล์`;
  if (n === 0) resultEl.hidden = true;
}

function renderRows() {
  rowsEl.innerHTML = '';
  state.files.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'frow';
    row.draggable = true;
    row.innerHTML =
      '<span class="pg"></span><span class="nm"></span><span class="meta"></span>' +
      '<span class="act">' +
      '<button type="button" title="เลื่อนขึ้น">▲</button>' +
      '<button type="button" title="เลื่อนลง">▼</button>' +
      '<button type="button" title="ลบ">✕</button>' +
      '</span>';
    row.querySelector('.nm').textContent = f.name;
    row.querySelector('.meta').textContent =
      `${formatBytes(f.size)}${f.pages ? ` · ${f.pages} หน้า` : ''}`;

    const [up, down, del] = row.querySelectorAll('button');
    up.addEventListener('click', () => move(i, -1));
    down.addEventListener('click', () => move(i, 1));
    del.addEventListener('click', () => { state.files.splice(i, 1); renderRows(); updateHead(); });

    row.addEventListener('dragstart', () => { state.dragIdx = i; });
    row.addEventListener('dragover', (e) => e.preventDefault());
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      if (state.dragIdx >= 0 && state.dragIdx !== i) move(state.dragIdx, i - state.dragIdx);
      state.dragIdx = -1;
    });
    rowsEl.appendChild(row);
  });
}

function move(from, delta) {
  const to = Math.max(0, Math.min(state.files.length - 1, from + delta));
  const [item] = state.files.splice(from, 1);
  state.files.splice(to, 0, item);
  renderRows();
}

async function addFiles(fileList) {
  let added = 0;
  for (const file of fileList) {
    try {
      const bytes = await readFileAsBytes(file);
      let pages = null;
      try {
        pages = (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
      } catch { /* encrypted / corrupt — keep the row without page count */ }
      state.files.push({ name: file.name, bytes, size: file.size, pages });
      added++;
    } catch {
      toast(`อ่าน ${file.name} ไม่สำเร็จ`, 'err');
    }
  }
  if (added) toast(`เพิ่ม ${added} ไฟล์`);
  renderRows();
  updateHead();
}

function showResult(bytes, name) {
  resultEl.hidden = false;
  resultEl.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'rname';
  title.textContent = name;
  const meta = document.createElement('div');
  meta.className = 'rmeta';
  meta.textContent = formatBytes(bytes.length);
  const btn = document.createElement('button');
  btn.className = 'btn pri';
  btn.style.marginTop = '10px';
  btn.textContent = 'ดาวน์โหลด';
  btn.addEventListener('click', () => download(bytes, name));
  resultEl.append(title, meta, btn);
}

async function run() {
  runBtn.disabled = true;
  runBtn.textContent = 'กำลังรวม…';
  try {
    const bytesList = state.files.map((f) => f.bytes);
    const out = await mergePdfs(bytesList, {
      order: orderSel.value,
      blankEvery: blankCb.checked ? 1 : 0,
    });
    state.outBytes = out;
    const name = outName.value.trim() || 'merged.pdf';
    showResult(out, name);
    toast('รวมเสร็จแล้ว');
  } catch (err) {
    toast(err?.message ?? String(err), 'err');
  } finally {
    runBtn.disabled = state.files.length < 2;
    runBtn.textContent = state.files.length < 2 ? 'รวมไฟล์' : `รวม ${state.files.length} ไฟล์`;
  }
}

bindDrop(drop, { onFiles: addFiles });
runBtn.addEventListener('click', run);
updateHead();