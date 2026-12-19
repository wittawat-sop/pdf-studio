import { PDFDocument } from 'pdf-lib';
import { canvasToPngBytes, stampSignature, verifyStampApplied } from '../lib/draw-signature.js';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import './i18n.js';

initTheme();

const canvas = document.getElementById('sigCanvas');
const pdfDrop = document.getElementById('pdfDrop');
const pdfInput = document.getElementById('pdfInput');
const penBtn = document.getElementById('penBtn');
const eraserBtn = document.getElementById('eraserBtn');
const undoBtn = document.getElementById('undoBtn');
const thicknessSlider = document.getElementById('thicknessSlider');
const colorPicker = document.getElementById('colorPicker');
const statusBadge = document.getElementById('statusBadge');
const applyBtn = document.getElementById('applyBtn');
const previewArea = document.getElementById('previewArea');
const fileHead = document.getElementById('fileHead');
const outName = document.getElementById('outName');
const appendPageChk = document.getElementById('appendPageChk');
const downloadPreviewBtn = document.getElementById('downloadPreviewBtn');

// ---- state ----
const state = {
  pdfBytes: null,
  pdfName: '',
  history: [], // for undo/redo (store ImageData or simpler: just track last N operations)
  isDrawing: false,
  eraserActive: false,
  toolMode: 'pen', // pen | eraser
};

// ---- canvas setup ----
function resizeCanvas() {
  const wrap = document.getElementById('canvasWrap');
  const rect = wrap.getBoundingClientRect();
  
  canvas.width = Math.min(600, rect.width - 24); // max 600px wide
  canvas.height = 280; // fixed height
  
  // Don't clear existing drawing — just prepare context without resetting background
  initCtx(true);
}

let ctx;
/** 
 * @param {boolean} keepExisting — ถ้า true ห้ามเคลียร์ลายเซ็นเดิม (use after initial load)
 */
function initCtx(keepExisting = false) {
  ctx = canvas.getContext('2d', { willReadFrequently: true });
  
  if (!ctx) throw new Error('Canvas 2D context ไม่พร้อมใช้งาน');
  
  // Only fill white background on FIRST use (pen mode, no PDF yet)
  if (!keepExisting && !state.pdfBytes) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else if (!keepExisting) {
    // New file uploaded — preserve current drawing (don't clear!)
    return;
  }
}

window.addEventListener('resize', debounce(resizeCanvas, 250));
debounce(() => window.dispatchEvent(new Event('DOMContentLoaded')), 0);

// ---- tool mode switching ----
function setToolMode(mode) {
  state.toolMode = mode;
  
  penBtn.classList.toggle('tool-active', mode === 'pen');
  eraserBtn.classList.toggle('tool-active', mode === 'eraser');
  
  statusBadge.textContent = mode === 'pen' ? '✎ Pen selected' : '⌫ Eraser selected';
}

// ---- drawing handlers ----
function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

function handleStart(e) {
  if (!ctx) return;
  
  state.isDrawing = true;
  const pos = getPos(e);
  
  if (state.toolMode === 'pen') {
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineWidth = thicknessSlider.value || 3;
    ctx.strokeStyle = colorPicker.value;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function handleMove(e) {
  if (!ctx || !state.isDrawing) return;
  
  const pos = getPos(e);
  
  if (state.toolMode === 'pen') {
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  } else {
    // Eraser: draw thick transparent stroke
    ctx.lineWidth = parseInt(thicknessSlider.value) + 5;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
}

function handleEnd() {
  if (!ctx || !state.isDrawing) return;
  
  state.isDrawing = false;
  
  // Add to history for undo (simplified: just store ImageData snapshot)
  try {
    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    state.history.push(snapshot);
    if (state.history.length > 30) state.history.shift(); // limit memory
    
    // Check if anything was drawn
    checkInkPresence();
  } catch (err) {
    console.error('History push failed:', err);
  }
}

// ---- ink detection ----
function checkInkPresence() {
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  
  for (let i = 3; i < imgData.data.length; i += 4) {
    if (imgData.data[i] > 25) { // Alpha threshold
      statusBadge.textContent = '✓ มีลายเซ็นแล้ว';
      applyBtn.disabled = false;
      return;
    }
  }
  
  statusBadge.textContent = '✗ ยังไม่มีลายเซ็น';
  applyBtn.disabled = true;
}

// ---- undo ----
function doUndo() {
  if (state.history.length === 0) {
    toast('ยังไม่มีอะไรให้ย้อนกลับ', 'warn');
    return;
  }
  
  const snapshot = state.history.pop();
  ctx.putImageData(snapshot, 0, 0);
  checkInkPresence();
}

// ---- clear canvas ----
function doClear() {
  initCtx();
  state.history.length = 0;
  statusBadge.textContent = 'Canvas ล้างแล้ว';
  applyBtn.disabled = true;
  toast('ล้าง canvas แล้ว', 'info');
}

// ---- bind events ----
penBtn.addEventListener('click', () => setToolMode('pen'));
eraserBtn.addEventListener('click', () => setToolMode('eraser'));
undoBtn.addEventListener('click', doUndo);

canvas.addEventListener('mousedown', handleStart);
canvas.addEventListener('mousemove', handleMove);
window.addEventListener('mouseup', handleEnd);
canvas.addEventListener('mouseleave', handleEnd);

// Touch support for mobile
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); handleStart(e.touches[0]); }, { passive: false });
canvas.addEventListener('touchmove', (e) => { e.preventDefault(); handleMove(e.touches[0]); }, { passive: false });
canvas.addEventListener('touchend', handleEnd);

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Backspace') { doUndo(); e.preventDefault(); }
  if (e.key === 'z' && !e.ctrlKey) { setToolMode(state.toolMode === 'pen' ? 'eraser' : 'pen'); }
});

// ---- file upload ----
// Support both drag-drop AND click-to-select input
bindDrop(pdfDrop, {
  onFiles: async (files) => await handlePdfFile(files[0])
});

pdfInput.addEventListener('change', async (e) => {
  await handlePdfFile(e.target.files?.[0]);
});

async function handlePdfFile(f) {
  if (!f) return;
  
  try {
    state.pdfBytes = await readFileAsBytes(f);
    state.pdfName = f.name;
    
    fileHead.textContent = `ไฟล์ PDF · ${f.name}`;
    outName.value = f.name.replace(/\.pdf$/i, '') + '-signed-draw.pdf';
    
    // IMPORTANT: Don't clear canvas when loading PDF — preserve any existing drawing!
    applyBtn.disabled = true; // wait until signature drawn
    
    toast(`โหลด ${f.name} (${formatBytes(f.size)}) แล้ว`, 'info');
  } catch (err) {
    console.error('PDF load error:', err);
    toast('ไม่สามารถโหลดไฟล์ได้: ' + err.message, 'err');
    fileHead.textContent = 'ไฟล์ PDF · ยังไม่มีไฟล์';
  }
}

// ---- apply signature to PDF ----
applyBtn.addEventListener('click', async () => {
  if (!state.pdfBytes) {
    toast('ยังไม่ได้เลือกไฟล์ PDF', 'err');
    return;
  }
  
  try {
    // Convert canvas → PNG bytes
    const sigImg = canvasToPngBytes(canvas);
    
    // Stamp onto PDF
    const signedPdf = await stampSignature(state.pdfBytes, sigImg, {
      appendPage: appendPageChk.checked,
      position: { x: undefined, y: undefined }, // default bottom-right
    });
    
    // Update preview area with result info
    previewArea.innerHTML = `
      <div class="result" style="margin-top:16px">
        <div class="rname">✓ ลายเซ็น embed เรียบร้อย</div>
        <div class="rmeta">ขนาดไฟล์เดิม: ${formatBytes(state.pdfBytes.length)} → ใหม่: ${formatBytes(signedPdf.length)}</div>
      </div>
    `;
    
    downloadPreviewBtn.disabled = false;
    previewArea.style.display = 'block';
    
    toast('Embed ลายเซ็นสำเร็จ!', 'ok');
    
  } catch (err) {
    toast('Embed ลายเซ็นไม่สำเร็จ: ' + err.message, 'err');
  }
});

// ---- download button ----
downloadPreviewBtn.addEventListener('click', () => {
  if (!previewArea.querySelector('.result')) {
    toast('ยังไม่ได้สร้าง PDF ตัวอย่าง', 'warn');
    return;
  }
  
  const filename = outName.value.trim() || 'signed-draw.pdf';
  
  // Re-generate signed PDF (cached in closure would be better, but this keeps it simple)
  canvasToPngBytes(canvas).then(sigImg => {
    stampSignature(state.pdfBytes, sigImg, { appendPage: appendPageChk.checked })
      .then(signedPdf => download(signedPdf, filename))
      .catch(() => toast('ดาวน์โหลดไม่สำเร็จ', 'err'));
  });
});

// ---- init ----
resizeCanvas();
setToolMode('pen');

// Debounce utility
function debounce(fn, delay) {
  let timer;
  return function(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}