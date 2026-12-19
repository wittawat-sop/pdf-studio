import { runBatch } from '../lib/batch.js';
import { addWatermark } from '../lib/watermark.js';
import { rotatePages } from '../lib/rotate.js';
import { encryptPdf } from '../lib/encrypt.js';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import './i18n.js';

initTheme();

const drop = document.getElementById('drop');
const rowsEl = document.getElementById('rows');
const fileHead = document.getElementById('fileHead');
const opSelect = document.getElementById('opSelect');
const runBtn = document.getElementById('run');
const resultTable = document.getElementById('resultTable');
const resultBody = document.getElementById('resultBody');
const resultNote = document.getElementById('resultNote');
const progressWrap = document.getElementById('progressWrap');
const progressBar = document.getElementById('progressBar');
const progressText = document.getElementById('progressText');
const progressFile = document.getElementById('progressFile');

const state = { files: [], results: [], busy: false };

/* ---------- operation config panels ---------- */
function syncOpPanels() {
  const op = opSelect.value;
  document.getElementById('cfgWatermark').hidden = op !== 'watermark';
  document.getElementById('cfgRotate').hidden = op !== 'rotate';
  document.getElementById('cfgEncrypt').hidden = op !== 'encrypt';
}
opSelect.addEventListener('change', syncOpPanels);

// ?op= deep link from the home page
const paramOp = new URLSearchParams(location.search).get('op');
if (paramOp && ['watermark', 'rotate', 'encrypt'].includes(paramOp)) {
  opSelect.value = paramOp;
  syncOpPanels();
}

/* ---------- files ---------- */
function updateHead() {
  const n = state.files.length;
  fileHead.textContent = n === 0 ? 'ไฟล์ · ยังไม่มีไฟล์' : `ไฟล์ · ${n} ไฟล์`;
  runBtn.disabled = n === 0 || state.busy;
  runBtn.textContent = state.busy ? 'กำลังรัน…' : n === 0 ? 'เริ่มรัน' : `เริ่มรัน (${n} ไฟล์)`;
}

function renderRows() {
  rowsEl.innerHTML = '';
  state.files.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'frow';
    row.innerHTML =
      '<span class="pg"></span><span class="nm"></span><span class="meta"></span>' +
      '<span class="act"><button type="button" title="ลบ">✕</button></span>';
    row.querySelector('.nm').textContent = f.name;
    row.querySelector('.meta').textContent = formatBytes(f.size);
    row.querySelector('button').addEventListener('click', () => {
      state.files.splice(i, 1);
      renderRows();
      updateHead();
    });
    rowsEl.appendChild(row);
  });
}

async function addFiles(fileList) {
  let added = 0;
  for (const file of fileList) {
    try {
      const bytes = await readFileAsBytes(file);
      state.files.push({ name: file.name, bytes, size: file.size });
      added++;
    } catch {
      toast(`อ่าน ${file.name} ไม่สำเร็จ`, 'err');
    }
  }
  if (added) toast(`เพิ่ม ${added} ไฟล์`);
  renderRows();
  updateHead();
}

/* ---------- operation builders ---------- */
function buildOperation() {
  const op = opSelect.value;

  if (op === 'watermark') {
    const text = document.getElementById('wmText').value.trim();
    if (!text) throw new Error('ต้องระบุข้อความลายน้ำ');
    const fontSize = Number(document.getElementById('wmSize').value);
    const opacity = Number(document.getElementById('wmOpacity').value);
    const angle = Number(document.getElementById('wmAngle').value);
    if (!Number.isFinite(fontSize) || fontSize <= 0) throw new Error('ขนาดฟอนต์ไม่ถูกต้อง');
    if (!(opacity >= 0.05 && opacity <= 1)) throw new Error('ความโปร่งใสต้องอยู่ระหว่าง 0.05–1');
    return async (bytes, file) => {
      let fontBytes = null;
      const fontFile = document.getElementById('wmFont').files[0];
      if (fontFile) fontBytes = await readFileAsBytes(fontFile);
      return addWatermark(bytes, { text, fontSize, opacity, angle, fontBytes });
    };
  }

  if (op === 'rotate') {
    const angle = Number(document.getElementById('rotAngle').value);
    return (bytes) => rotatePages(bytes, { angle });
  }

  if (op === 'encrypt') {
    const pass = document.getElementById('encPass').value;
    if (!pass) throw new Error('ต้องระบุรหัสผ่าน');
    if (document.getElementById('encConfirm').checked && pass !== document.getElementById('encPass2').value) {
      throw new Error('รหัสผ่านไม่ตรงกัน');
    }
    return (bytes) => encryptPdf(bytes, { userPassword: pass });
  }

  throw new Error('ไม่รู้จักงานที่เลือก');
}

/* ---------- results table ---------- */
function renderResults() {
  resultTable.hidden = false;
  resultBody.innerHTML = '';
  state.results.forEach((r, i) => {
    const tr = document.createElement('tr');
    const status = r.ok
      ? '<span class="status done">สำเร็จ</span>'
      : `<span class="status err">ล้มเหลว</span>`;
    const action = r.ok
      ? ''
      : `<span class="err" title="${r.error ?? ''}">${r.error ?? 'ข้อผิดพลาด'}</span>`;
    tr.innerHTML =
      `<td><span class="fname" title="${r.file}">${r.file}</span></td>` +
      `<td>${status}</td>` +
      `<td>${action}</td>`;
    if (r.ok) {
      const td = tr.querySelector('td:last-child');
      const a = document.createElement('a');
      a.textContent = 'ดาวน์โหลด';
      a.href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' }));
      a.download = r.file.replace(/\.pdf$/i, '') + '_done.pdf';
      tr.querySelector('td:last-child').appendChild(a);
    }
    resultBody.appendChild(tr);
  });
  const ok = state.results.filter((r) => r.ok).length;
  resultNote.hidden = false;
  resultNote.textContent = `สำเร็จ ${ok} / ${state.results.length} ไฟล์`;
}

/* ---------- run ---------- */
runBtn.addEventListener('click', async () => {
  if (state.busy || !state.files.length) return;
  let operation;
  try {
    operation = buildOperation();
  } catch (err) {
    toast(err.message, 'err');
    return;
  }

  state.busy = true;
  updateHead();
  progressWrap.hidden = false;
  progressBar.style.width = '0%';
  progressText.textContent = `0 / ${state.files.length}`;
  progressFile.textContent = '';

  try {
    state.results = await runBatch(state.files, operation, (done, total, file) => {
      progressBar.style.width = `${Math.round((done / total) * 100)}%`;
      progressText.textContent = `${done} / ${total}`;
      progressFile.textContent = file.name;
    });
    renderResults();
    toast('รันเสร็จแล้ว');
  } catch (err) {
    toast(err?.message ?? String(err), 'err');
  } finally {
    state.busy = false;
    updateHead();
  }
});

bindDrop(drop, { onFiles: addFiles });
syncOpPanels();
updateHead();