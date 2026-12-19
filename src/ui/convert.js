import JSZip from 'jszip';
import { pdfToImages } from '../lib/pdfToImages.js';
import { imagesToPdf } from '../lib/imagesToPdf.js';
import { readFileAsBytes, download, formatBytes, detectImageType } from '../lib/files.js';
import { initTheme } from './theme.js';
import { toast, bindDrop, parseRanges } from './common.js';
import './i18n.js';

initTheme();

/* ---------- tabs ---------- */
const tabs = document.querySelectorAll('.tabs button');
tabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabs.forEach((b) => b.classList.toggle('on', b === btn));
    document.getElementById('tab-pdf2img').hidden = btn.dataset.tab !== 'pdf2img';
    document.getElementById('tab-img2pdf').hidden = btn.dataset.tab !== 'img2pdf';
  });
});

/* ---------- PDF → image ---------- */
const pdfState = { bytes: null, name: 'document.pdf', pages: 0 };
const pdfInfo = document.getElementById('pdfInfo');
const runBtn = document.getElementById('runPdf2img');
const previewWrap = document.getElementById('previewWrap');
const preview = document.getElementById('preview');
let results = []; // {name, blob}

let dpi = 300;
document.getElementById('dpiSeg').querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    dpi = Number(btn.dataset.dpi);
    document.getElementById('dpiSeg').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b === btn);
    });
  });
});

function updatePdfRun() {
  runBtn.disabled = !pdfState.bytes;
  runBtn.textContent = pdfState.bytes ? `แปลงเป็นรูป (${pdfState.pages} หน้า)` : 'แปลงเป็นรูป';
}

async function loadPdf(fileList) {
  const file = fileList[0];
  if (!file) return;
  try {
    pdfState.bytes = await readFileAsBytes(file);
    pdfState.name = file.name;
    pdfState.pages = await countPages(pdfState.bytes);
    pdfInfo.textContent = `${file.name} · ${formatBytes(file.size)} · ${pdfState.pages} หน้า`;
    toast(`โหลด ${file.name} สำเร็จ`);
  } catch {
    toast('อ่านไฟล์ไม่สำเร็จ — อาจเป็นไฟล์ถูกเข้ารหัส', 'err');
    pdfState.bytes = null;
    pdfInfo.textContent = '';
  }
  previewWrap.hidden = true;
  preview.innerHTML = '';
  updatePdfRun();
}

async function countPages(bytes) {
  const { PDFDocument } = await import('pdf-lib');
  return (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
}

function nameFor(index, ext) {
  const pattern = document.getElementById('pattern').value || 'page-{n}.{ext}';
  return pattern
    .replaceAll('{n}', String(index).padStart(2, '0'))
    .replaceAll('{ext}', ext)
    .replace(/[<>:"|?*]/g, '_');
}

async function runPdf2img() {
  if (!pdfState.bytes) return;
  runBtn.disabled = true;
  runBtn.textContent = 'กำลังแปลง…';
  try {
    const format = document.querySelector('input[name="fmt"]:checked').value;
    const ext = format === 'jpg' ? 'jpg' : 'png';
    const rangeText = document.getElementById('pageRange').value.trim();
    let pages = 'all';
    if (rangeText) pages = parseRanges(rangeText, pdfState.pages).flat();

    results = await pdfToImages(pdfState.bytes, { format, scale: dpi / 72, pages });
    results = results.map((r, i) => ({
      name: nameFor(i + 1, ext),
      blob: r.blob,
    }));

    preview.innerHTML = '';
    results.forEach((r) => {
      const fig = document.createElement('figure');
      const img = document.createElement('img');
      img.src = URL.createObjectURL(r.blob);
      img.addEventListener('load', () => URL.revokeObjectURL(img.src), { once: true });
      const cap = document.createElement('figcaption');
      cap.textContent = `${r.name} · ${formatBytes(r.blob.size)}`;
      fig.append(img, cap);
      preview.appendChild(fig);
    });
    previewWrap.hidden = false;
    toast(`แปลงแล้ว ${results.length} รูป`);
  } catch (err) {
    toast(err?.message ?? String(err), 'err');
  } finally {
    updatePdfRun();
  }
}

document.getElementById('dlZip').addEventListener('click', async () => {
  if (!results.length) return;
  const zip = new JSZip();
  results.forEach((r) => zip.file(r.name, r.blob));
  const blob = await zip.generateAsync({ type: 'blob' });
  download(blob, `${pdfState.name.replace(/\.pdf$/i, '')}_images.zip`, 'application/zip');
});

document.getElementById('dlEach').addEventListener('click', () => {
  results.forEach((r) => download(r.blob, r.name, r.blob.type));
});

bindDrop(document.getElementById('pdfDrop'), { onFiles: loadPdf });
runBtn.addEventListener('click', runPdf2img);
updatePdfRun();

/* ---------- image → PDF ---------- */
const imgState = { files: [] };
const imgList = document.getElementById('imgList');
const runImgBtn = document.getElementById('runImg2pdf');

function renderImgList() {
  imgList.innerHTML = '';
  imgState.files.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'frow';
    row.innerHTML =
      '<img class="thumb"><span class="nm"></span><span class="meta"></span>' +
      '<span class="act"><button type="button" title="ลบ">✕</button></span>';
    row.querySelector('img').src = f.url;
    row.querySelector('.nm').textContent = f.name;
    row.querySelector('.meta').textContent = formatBytes(f.size);
    row.querySelector('button').addEventListener('click', () => {
      URL.revokeObjectURL(f.url);
      imgState.files.splice(i, 1);
      renderImgList();
    });
    imgList.appendChild(row);
  });
  runImgBtn.disabled = imgState.files.length === 0;
  runImgBtn.textContent = imgState.files.length ? `สร้าง PDF (${imgState.files.length} รูป)` : 'สร้าง PDF';
}

async function addImages(fileList) {
  for (const file of fileList) {
    try {
      const bytes = await readFileAsBytes(file);
      const type = detectImageType(bytes);
      if (!type) {
        toast(`${file.name} — รองรับเฉพาะ PNG, JPG`, 'err');
        continue;
      }
      imgState.files.push({ name: file.name, bytes, size: file.size, type, url: URL.createObjectURL(file) });
    } catch {
      toast(`อ่าน ${file.name} ไม่สำเร็จ`, 'err');
    }
  }
  renderImgList();
}

runImgBtn.addEventListener('click', async () => {
  if (!imgState.files.length) return;
  runImgBtn.disabled = true;
  runImgBtn.textContent = 'กำลังสร้าง…';
  try {
    const out = await imagesToPdf(imgState.files.map(({ bytes, type }) => ({ bytes, type })));
    download(out, document.getElementById('pdfOutName').value.trim() || 'images.pdf');
    toast('สร้าง PDF เรียบร้อย');
  } catch (err) {
    toast(err?.message ?? String(err), 'err');
  } finally {
    renderImgList();
  }
});

bindDrop(document.getElementById('imgDrop'), { onFiles: addImages });