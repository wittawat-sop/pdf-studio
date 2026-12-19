import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { PDFDocument, rgb } from 'pdf-lib';
import { readFileAsBytes, download, formatBytes } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop } from './common.js';
import './i18n.js';

GlobalWorkerOptions.workerSrc = workerUrl;

const COLORS = [
  { name: 'เหลือง', hex: '#FDE047', pdf: [0.992, 0.878, 0.278] },
  { name: 'เขียว', hex: '#86EFAC', pdf: [0.525, 0.937, 0.675] },
  { name: 'ฟ้า', hex: '#93C5FD', pdf: [0.573, 0.773, 0.992] },
  { name: 'ชมพู', hex: '#F9A8D4', pdf: [0.976, 0.659, 0.827] },
];

const state = {
  pdfBytes: null,
  pdfName: 'document.pdf',
  pdfDoc: null,
  numPages: 0,
  scale: 1,
  tool: 'highlight',
  colorIdx: 0,
  pageEls: [], // {index, el, canvas, svg, renderTask, vp, rendered}
  annos: new Map(), // pageIndex -> [{kind, ...}] (PDF user space)
  drawing: null,
};

const pagesWrap = document.getElementById('pagesWrap');
const emptyNote = document.getElementById('emptyNote');
const editorBar = document.getElementById('editorBar');
const pageNav = document.getElementById('pageNav');
const pageLabel = document.getElementById('pageLabel');

/* ---------- toolbar ---------- */
const colorGrp = document.getElementById('colorGrp');
COLORS.forEach((c, i) => {
  const btn = document.createElement('button');
  btn.className = 'swatch' + (i === 0 ? ' on' : '');
  btn.style.background = c.hex;
  btn.title = c.name;
  btn.addEventListener('click', () => {
    state.colorIdx = i;
    colorGrp.querySelectorAll('.swatch').forEach((s, j) => s.classList.toggle('on', j === i));
    redrawAll();
  });
  colorGrp.appendChild(btn);
});

editorBar.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.tool = btn.dataset.tool;
    editorBar.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b === btn));
    state.pageEls.forEach(({ svg }) => svg.classList.toggle('tool-active', state.tool !== 'none'));
  });
});

document.getElementById('undoBtn').addEventListener('click', () => {
  const idx = currentPageIndex();
  const list = state.annos.get(idx);
  if (!list?.length) return toast('ไม่มีอะไรให้เลิกทำ', 'err');
  list.pop();
  const p = state.pageEls.find((e) => e.index === idx);
  if (p) redrawPage(p);
  toast('เลิกทำแล้ว');
});

document.getElementById('clearBtn').addEventListener('click', () => {
  const idx = currentPageIndex();
  state.annos.set(idx, []);
  const p = state.pageEls.find((e) => e.index === idx);
  if (p) redrawPage(p);
  toast('ล้างเครื่องหมายหน้าปัจจุบันแล้ว');
});

document.getElementById('zoomIn').addEventListener('click', () => setZoom(state.scale * 1.25));
document.getElementById('zoomOut').addEventListener('click', () => setZoom(state.scale * 0.8));
document.getElementById('prevPage').addEventListener('click', () => scrollToPage(currentPageIndex() - 1));
document.getElementById('nextPage').addEventListener('click', () => scrollToPage(currentPageIndex() + 1));

document.getElementById('exportBtn').addEventListener('click', exportPdf);

/* ---------- helpers ---------- */
function currentPageIndex() {
  const top = pagesWrap.scrollTop;
  let best = 0;
  let bestDist = Infinity;
  state.pageEls.forEach((p) => {
    const d = Math.abs(p.el.offsetTop - top);
    if (d < bestDist) { bestDist = d; best = p.index; }
  });
  return best;
}

function scrollToPage(idx) {
  const p = state.pageEls[idx];
  if (p) p.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function redrawPage(p) {
  const list = state.annos.get(p.index) ?? [];
  p.svg.innerHTML = '';
  if (!p.vp) return;
  list.forEach((a) => {
    if (a.kind === 'highlight') {
      const [x1, y1] = p.vp.convertToViewportPoint(a.x, a.y + a.h);
      const [x2, y2] = p.vp.convertToViewportPoint(a.x + a.w, a.y);
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', Math.min(x1, x2));
      r.setAttribute('y', Math.min(y1, y2));
      r.setAttribute('width', Math.abs(x2 - x1));
      r.setAttribute('height', Math.abs(y2 - y1));
      r.setAttribute('fill', a.color);
      r.setAttribute('fill-opacity', '0.45');
      p.svg.appendChild(r);
    } else if (a.kind === 'stroke') {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const d = a.points.map(([x, y], i) => {
        const [vx, vy] = p.vp.convertToViewportPoint(x, y);
        return `${i === 0 ? 'M' : 'L'}${vx.toFixed(1)} ${vy.toFixed(1)}`;
      }).join(' ');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', a.color);
      path.setAttribute('stroke-width', String(a.width));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      p.svg.appendChild(path);
    }
  });
}

function redrawAll() {
  state.pageEls.forEach((p) => redrawPage(p));
}

/* ---------- pointer drawing ---------- */
function localPoint(e, p) {
  const rect = p.el.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
}

function attachPointer(p) {
  const svg = p.svg;
  svg.addEventListener('pointerdown', (e) => {
    if (state.tool === 'none') return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    const [lx, ly] = localPoint(e, p);
    const [px, py] = p.vp.convertToPdfPoint(lx, ly);
    state.drawing = {
      page: p,
      start: [lx, ly],
      pdfStart: [px, py],
      points: [[px, py]],
    };
  });

  svg.addEventListener('pointermove', (e) => {
    if (!state.drawing || state.drawing.page !== p) return;
    const [lx, ly] = localPoint(e, p);
    const [px, py] = p.vp.convertToPdfPoint(lx, ly);
    state.drawing.points.push([px, py]);
    previewStroke(p);
  });

  svg.addEventListener('pointerup', (e) => {
    if (!state.drawing || state.drawing.page !== p) return;
    const d = state.drawing;
    state.drawing = null;
    const color = COLORS[state.colorIdx].hex;
    const list = state.annos.get(p.index) ?? [];
    if (state.tool === 'highlight') {
      const [x1, y1] = d.pdfStart;
      const [x2, y2] = d.points[d.points.length - 1];
      list.push({ kind: 'highlight', x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), color });
    } else if (state.tool === 'pen') {
      list.push({ kind: 'stroke', points: d.points, color, width: 2.5 });
    }
    state.annos.set(p.index, list);
    redrawPage(p);
  });
}

function previewStroke(p) {
  const d = state.drawing;
  if (!d || d.page !== p) return;
  // lightweight live preview: redraw just the in-progress stroke as a temp path
  redrawPage(p);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const pts = d.points.map(([x, y]) => p.vp.convertToViewportPoint(x, y));
  path.setAttribute('d', pts.map(([vx, vy], i) => `${i === 0 ? 'M' : 'L'}${vx.toFixed(1)} ${vy.toFixed(1)}`).join(' '));
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', COLORS[state.colorIdx].hex);
  path.setAttribute('stroke-width', String(state.tool === 'pen' ? 2.5 : 1));
  path.setAttribute('stroke-opacity', '0.6');
  if (state.tool === 'highlight' && pts.length > 1) {
    path.setAttribute('stroke-width', '1');
    path.setAttribute('stroke-dasharray', '4 3');
  }
  path.setAttribute('stroke-linecap', 'round');
  p.svg.appendChild(path);
}

/* ---------- rendering ---------- */
let observer = null;

async function setZoom(next) {
  if (!state.pdfDoc) return;
  next = Math.min(3, Math.max(0.5, next));
  state.scale = next;
  document.getElementById('zoomLabel').textContent = `${Math.round(next * 100)}%`;
  for (const p of state.pageEls) {
    p.renderTask?.cancel();
    p.rendered = false;
  }
  if (observer) observer.disconnect();
  observePages();
}

function observePages() {
  observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const idx = Number(entry.target.dataset.index);
        const p = state.pageEls[idx];
        if (p && !p.rendered) renderPage(p);
      }
    });
  }, { root: pagesWrap, rootMargin: '300px' });
  state.pageEls.forEach((p) => observer.observe(p.el));
}

async function renderPage(p) {
  if (p.rendered || !state.pdfDoc) return;
  p.rendered = true;
  try {
    const page = await state.pdfDoc.getPage(p.index + 1);
    const vp = page.getViewport({ scale: state.scale });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    p.canvas.width = Math.floor(vp.width * dpr);
    p.canvas.height = Math.floor(vp.height * dpr);
    p.canvas.style.width = `${vp.width}px`;
    p.canvas.style.height = `${vp.height}px`;
    p.el.style.width = `${vp.width}px`;
    p.el.style.height = `${vp.height}px`;
    p.svg.setAttribute('width', vp.width);
    p.svg.setAttribute('height', vp.height);
    p.svg.setAttribute('viewBox', `0 0 ${vp.width} ${vp.height}`);
    p.vp = vp;
    const ctx = p.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    p.renderTask = page.render({ canvasContext: ctx, viewport: vp });
    await p.renderTask.promise;
    redrawPage(p);
  } catch (err) {
    if (err?.name === 'RenderingCancelledException') return;
    toast(`เรนเดอร์หน้า ${p.index + 1} ไม่สำเร็จ`, 'err');
  }
}

/* ---------- load ---------- */
async function loadPdf(fileList) {
  const file = fileList[0];
  if (!file) return;
  try {
    state.pdfBytes = await readFileAsBytes(file);
    state.pdfName = file.name;
    state.pdfDoc = await getDocument({ data: state.pdfBytes.slice() }).promise;
    state.numPages = state.pdfDoc.numPages;
    if (state.numPages > 120) toast(`ไฟล์มี ${state.numPages} หน้า — เรนเดอร์เฉพาะหน้า visible เพื่อความเร็ว`, 'info', 5000);
  } catch (err) {
    const msg = err?.name === 'PasswordException'
      ? 'ไฟล์ถูกเข้ารหัส — ต้องใส่รหัสผ่านก่อนเปิด (ลองเครื่องมือเข้ารหัส)'
      : 'เปิดไฟล์ไม่สำเร็จ — อาจเป็นไฟล์ PDF ไม่ถูกต้อง';
    toast(msg, 'err');
    return;
  }

  pagesWrap.innerHTML = '';
  state.pageEls = [];
  state.annos.clear();
  emptyNote.remove();
  editorBar.hidden = false;
  pagesWrap.hidden = false;
  pageNav.hidden = false;
  pageLabel.textContent = `1 / ${state.numPages}`;

  for (let i = 0; i < state.numPages; i++) {
    const el = document.createElement('div');
    el.className = 'page';
    el.dataset.index = String(i);
    const canvas = document.createElement('canvas');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('tool-active');
    el.append(canvas, svg);
    pagesWrap.appendChild(el);
    const p = { index: i, el, canvas, svg, renderTask: null, vp: null, rendered: false };
    state.pageEls.push(p);
    attachPointer(p);
  }

  observePages();
  toast(`โหลด ${file.name} · ${state.numPages} หน้า`);
}

/* ---------- export ---------- */
async function exportPdf() {
  if (!state.pdfBytes) return;
  const btn = document.getElementById('exportBtn');
  btn.disabled = true;
  btn.textContent = 'กำลังฝังเครื่องหมาย…';
  try {
    const doc = await PDFDocument.load(state.pdfBytes, { ignoreEncryption: true });
    const pages = doc.getPages();
    state.annos.forEach((list, idx) => {
      if (!list?.length || idx >= pages.length) return;
      const page = pages[idx];
      list.forEach((a) => {
        if (a.kind === 'highlight') {
          page.drawRectangle({
            x: a.x, y: a.y, width: a.w, height: a.h,
            opacity: 0.45,
            color: rgb(...COLORS.find((c) => c.hex === a.color)?.pdf ?? [0.99, 0.88, 0.28]),
          });
        } else if (a.kind === 'stroke') {
          const color = rgb(...COLORS.find((c) => c.hex === a.color)?.pdf ?? [0, 0, 0]);
          for (let i = 1; i < a.points.length; i++) {
            page.drawLine({
              start: { x: a.points[i - 1][0], y: a.points[i - 1][1] },
              end: { x: a.points[i][0], y: a.points[i][1] },
              thickness: a.width,
              color,
              opacity: 0.9,
            });
          }
        }
      });
    });
    const out = await doc.save();
    download(out, `${state.pdfName.replace(/\.pdf$/i, '')}_annotated.pdf`);
    toast('ฝังเครื่องหมายเสร็จแล้ว');
  } catch (err) {
    toast(err?.message ?? String(err), 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'ดาวน์โหลด PDF (พร้อมเครื่องหมาย)';
  }
}

bindDrop(document.getElementById('drop'), { onFiles: loadPdf });
pagesWrap.addEventListener('scroll', () => {
  pageLabel.textContent = `${currentPageIndex() + 1} / ${state.numPages}`;
}, { passive: true });