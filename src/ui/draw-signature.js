import { PDFDocument } from 'pdf-lib';
import { canvasToPngBytes, stampSignature, verifyStampApplied } from '../lib/draw-signature.js';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import { t } from './i18n.js';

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
  
  if (!ctx) throw new Error(t('err_canvas_ctx'));
  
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
  
  statusBadge.textContent = mode === 'pen' ? t('badge_pen_sel') : t('badge_eraser_sel');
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
      statusBadge.textContent = t('badge_has_sig');
      applyBtn.disabled = false;
      return;
    }
  }
  
  statusBadge.textContent = t('badge_no_sig');
  applyBtn.disabled = true;
}

// ---- undo ----
function doUndo() {
  if (state.history.length === 0) {
    toast(t('toast_nothing_undo_draw'), 'warn');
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
  statusBadge.textContent = t('badge_cleared');
  applyBtn.disabled = true;
  toast(t('toast_canvas_cleared'), 'info');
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

function updateFileHead() {
  fileHead.textContent = state.pdfName
    ? t('file_head_pdf_name', { name: state.pdfName })
    : t('head_pdf_no_file');
}

async function handlePdfFile(f) {
  if (!f) return;
  
  try {
    state.pdfBytes = await readFileAsBytes(f);
    state.pdfName = f.name;
    
    updateFileHead();
    outName.value = f.name.replace(/\.pdf$/i, '') + '-signed-draw.pdf';
    
    // IMPORTANT: Don't clear canvas when loading PDF — preserve any existing drawing!
    applyBtn.disabled = true; // wait until signature drawn
    
    toast(t('toast_loaded_with_size', { name: f.name, size: formatBytes(f.size) }), 'info');
  } catch (err) {
    console.error('PDF load error:', err);
    state.pdfName = '';
    toast(t('err_file_load_fail', { e: err.message }), 'err');
    updateFileHead();
  }
}

// ---- apply signature to PDF ----
applyBtn.addEventListener('click', async () => {
  if (!state.pdfBytes) {
    toast(t('toast_no_pdf_selected'), 'err');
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
        <div class="rname">${t('rname_embedded')}</div>
        <div class="rmeta">${t('rmeta_sizes', { a: formatBytes(state.pdfBytes.length), b: formatBytes(signedPdf.length) })}</div>
      </div>
    `;
    
    downloadPreviewBtn.disabled = false;
    previewArea.style.display = 'block';
    
    toast(t('toast_embed_ok'), 'ok');
    
  } catch (err) {
    toast(t('toast_embed_fail', { e: err.message }), 'err');
  }
});

// ---- download button ----
downloadPreviewBtn.addEventListener('click', () => {
  if (!previewArea.querySelector('.result')) {
    toast(t('toast_no_sample_pdf'), 'warn');
    return;
  }
  
  const filename = outName.value.trim() || 'signed-draw.pdf';
  
  // Re-generate signed PDF (cached in closure would be better, but this keeps it simple)
  canvasToPngBytes(canvas).then(sigImg => {
    stampSignature(state.pdfBytes, sigImg, { appendPage: appendPageChk.checked })
      .then(signedPdf => download(signedPdf, filename))
      .catch(() => toast(t('toast_download_fail'), 'err'));
  });
});

// ---- re-render dynamic text when language changes ----
document.addEventListener('langchange', () => {
  setToolMode(state.toolMode);
  updateFileHead();
  if (ctx && state.history.length >= 0) checkInkPresence();
});

// ---- init ----
resizeCanvas();
setToolMode('pen');
updateFileHead();

// Debounce utility
function debounce(fn, delay) {
  let timer;
  return function(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}