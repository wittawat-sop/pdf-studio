import { PDFDocument } from 'pdf-lib';
import { compressPdf } from '../lib/compress.js';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import './i18n.js';

initTheme();

const drop = document.getElementById('drop');
const fileHead = document.getElementById('fileHead');
const outName = document.getElementById('outName');
const runBtn = document.getElementById('run');
const resultEl = document.getElementById('result');
const rowsEl = document.getElementById('rows');

let state = { bytes: null, name: 'compressed.pdf', originalSize: 0 };

function updateHead() {
  const hasFile = !!state.bytes;
  fileHead.textContent = hasFile ? `ไฟล์ · ${formatBytes(state.originalSize)}` : 'ไฟล์ · ยังไม่มีไฟล์';
  runBtn.disabled = !hasFile;
  resultEl.hidden = true;
}

async function addFile(fileList) {
  const f = fileList?.[0];
  if (!f) return;
  
  try {
    state.bytes = await readFileAsBytes(f);
    state.originalSize = f.size;
    const doc = await PDFDocument.load(state.bytes, { ignoreEncryption: true });
    const pages = doc.getPageCount();
    fileHead.textContent = `ไฟล์ · ${formatBytes(f.size)}${pages > 1 ? ` (${pages} หน้า)` : ''}`;
    
    // Auto-update output name based on input
    if (!outName.value || outName.value === 'compressed.pdf') {
      outName.value = f.name.replace(/\.pdf$/i, '') + '-compressed.pdf';
    }
  } catch (e) {
    toast(`อ่านไฟล์ไม่สำเร็จ: ${e?.message ?? e}`, 'err');
  }
  
  rowsEl.innerHTML = '';
  const row = document.createElement('div');
  row.className = 'frow';
  row.innerHTML = `<span class="pg"></span><span class="nm">${state.name}</span><span class="meta">${formatBytes(state.originalSize)}</span>`;
  rowsEl.appendChild(row);
  updateHead();
}

async function run() {
  runBtn.disabled = true;
  runBtn.textContent = 'กำลังบีบอัด…';
  
  try {
    const { compressed, originalSize, newSize } = await compressPdf(state.bytes);
    
    if (!compressed) {
      toast(`ไฟล์ ${formatBytes(originalSize)} มีขนาดแล้ว — ไม่สามารถบีบอัดได้อีก`, 'info');
      resultEl.hidden = false;
      resultEl.innerHTML = `<div class="rmeta">ผลลัพธ์: ${formatBytes(newSize)}</div>`;
    } else {
      const name = outName.value.trim() || 'compressed.pdf';
      showResult(compressed, name);
      toast(`✅ ลดขนาดจาก ${formatBytes(originalSize)} → ${formatBytes(newSize)} (${(100 - (newSize / originalSize) * 100).toFixed(0)}%)`);
    }
  } catch (err) {
    toast(err?.message ?? String(err), 'err');
  } finally {
    runBtn.disabled = !state.bytes;
    runBtn.textContent = 'บีบอัด';
  }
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

bindDrop(drop, { onFiles: addFile });
runBtn.addEventListener('click', run);
updateHead();