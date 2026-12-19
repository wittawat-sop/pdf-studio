import { signPdfBytes, verifySignedPdfBytes } from '../lib/pdf-sign.js';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import './i18n.js';

initTheme();

const drop = document.getElementById('drop');
const fileHead = document.getElementById('fileHead');
const fileInput = document.getElementById('fileInput');
const outName = document.getElementById('outName');
const signerName = document.getElementById('signerName');
const keyMode = document.getElementById('keyMode');
const p12Box = document.getElementById('p12Box');
const pemBox = document.getElementById('pemBox');
const p12Drop = document.getElementById('p12Drop');
const p12Input = document.getElementById('p12Input');
const p12Pass = document.getElementById('p12Pass');
const pemKey = document.getElementById('pemKey');
const pemCert = document.getElementById('pemCert');
const runBtn = document.getElementById('run');
const resultEl = document.getElementById('result');

const state = { pdfBytes: null, pdfName: 'document.pdf', p12Bytes: null, mode: 'p12' };

function updateHead() {
  fileHead.textContent = state.pdfBytes ? `ไฟล์ · ${state.pdfName}` : 'ไฟล์ · ยังไม่มีไฟล์';
  runBtn.disabled = !state.pdfBytes;
  resultEl.hidden = !state.pdfBytes;
}

function updateMode() {
  p12Box.hidden = state.mode !== 'p12';
  pemBox.hidden = state.mode !== 'pem';
  for (const b of keyMode.querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.mode === state.mode);
  }
}

bindDrop(drop, {
  onFiles: async (files) => {
    const f = files[0];
    if (!f) return;
    state.pdfBytes = await readFileAsBytes(f);
    state.pdfName = f.name;
    outName.value = f.name.replace(/\.pdf$/i, '') + '-signed.pdf';
    updateHead();
    toast(`โหลด ${f.name} (${formatBytes(f.size)}) แล้ว`, 'info');
  },
});

bindDrop(p12Drop, {
  onFiles: async (files) => {
    const f = files[0];
    if (!f) return;
    state.p12Bytes = new Uint8Array(await f.arrayBuffer());
    toast(`โหลด ${f.name} แล้ว`, 'info');
  },
});

keyMode.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-mode]');
  if (!b) return;
  state.mode = b.dataset.mode;
  updateMode();
});

async function getKeyCert() {
  if (state.mode === 'p12') {
    if (!state.p12Bytes) throw new Error('ยังไม่ได้เลือกไฟล์ .p12/.pfx');
    if (!p12Pass.value) throw new Error('ยังไม่ได้ใส่รหัสผ่าน .p12');
    // p12 parsing is handled inside signPdfBytes via parseKeyCert
    return { p12: state.p12Bytes, p12Password: p12Pass.value };
  }
  const keyPem = pemKey.value.trim();
  const certPem = pemCert.value.trim();
  if (!keyPem || !certPem) throw new Error('ยังไม่ได้ใส่ PEM ของ private key / certificate');
  return { privateKeyPem: keyPem, certificatePem: certPem };
}

runBtn.addEventListener('click', async () => {
  runBtn.disabled = true;
  runBtn.textContent = 'กำลังเซ็น…';
  resultEl.hidden = false;
  resultEl.innerHTML = '<div class="kv">กำลังสร้างลายเซ็น…</div>';
  try {
    const opts = { ...(await getKeyCert()), name: signerName.value.trim() || 'PDF Studio' };
    const signed = await signPdfBytes(state.pdfBytes, opts);
    const check = verifySignedPdfBytes(signed);
    const badge = check.valid
      ? '<span class="badge ok">✓ signature valid</span>'
      : '<span class="badge bad">✗ signature INVALID</span>';
    resultEl.innerHTML =
      badge +
      '<div class="kv">ผู้เซ็น (cert): ' + escapeHtml(check.subject) + '<br>' +
      'ByteRange: [' + check.byteRange.join(', ') + '] · data ' + formatBytes(check.signedBytes) + '<br>' +
      'ไฟล์ผลลัพธ์: ' + formatBytes(signed.length) + '</div>' +
      '<button class="btn sec" id="dl">ดาวน์โหลดไฟล์เซ็นแล้ว</button>';
    document.getElementById('dl').addEventListener('click', () => {
      download(signed, outName.value.trim() || 'signed.pdf');
      toast('ดาวน์โหลดแล้ว', 'info');
    });
    toast(check.valid ? 'เซ็นสำเร็จ — verify ผ่าน' : 'เซ็นเสร็จแต่ verify ไม่ผ่าน', check.valid ? 'info' : 'err');
  } catch (err) {
    resultEl.innerHTML = '<div class="kv">เกิดข้อผิดพลาด:</div>' + escapeHtml(String(err.message ?? err));
    toast('เซ็นไม่สำเร็จ: ' + (err.message ?? err), 'err');
  } finally {
    runBtn.disabled = false;
    runBtn.textContent = 'เซ็นเอกสาร';
  }
});

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

updateMode();
updateHead();