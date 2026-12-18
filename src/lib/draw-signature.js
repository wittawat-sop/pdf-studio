// draw-signature.js — วาดลายเซ็นแล้ว embed ลง PDF (client-side เท่านั้น)
import { PDFDocument } from 'pdf-lib';

const MARGIN = 8; // px ขอบ canvas ที่กันการโดนตัดออก

/** แปลง canvas เป็น PNG bytes พร้อม crop area รอบลายเซ็นจริง */
export function canvasToPngBytes(canvas) {
  if (!canvas || !canvas.isConnected) throw new Error('Canvas ไม่พร้อมใช้งาน');
  
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  if (w === 0 || h === 0) throw new Error('Canvas ว่างเปล่า');

  // Crop to actual ink area + small margin
  const imgData = ctx.getImageData(0, 0, w, h);
  let minX = w, maxX = 0, minY = h, maxY = 0;
  
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (imgData.data[i+3] > 25) { // alpha threshold
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (minX >= maxX || minY >= maxY) {
    throw new Error('ไม่เจอลายเซ็น — ยังไม่ได้วาด');
  }

  const margin = MARGIN;
  minX = Math.max(0, minX - margin);
  maxX = Math.min(w - 1, maxX + margin);
  minY = Math.max(0, minY - margin);
  maxY = Math.min(h - 1, maxY + margin);

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  
  // Create cropped canvas
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = cropW;
  tmpCanvas.height = cropH;
  const tctx = tmpCanvas.getContext('2d', { willReadFrequently: true });
  tctx.drawImage(canvas, -minX, -minY);

  // Convert to PNG data URL → bytes (ensure non-empty)
  const dataUrl = tmpCanvas.toDataURL('image/png');
  const prefix = 'data:image/png;base64,';
  
  if (!dataUrl.startsWith(prefix) || dataUrl.length <= prefix.length) {
    throw new Error('แปลง canvas เป็น PNG ล้มเหลว — ข้อมูลว่างเปล่า');
  }
  
  const base64 = dataUrl.slice(prefix.length);
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  
  if (bytes.length === 0) {
    throw new Error('PNG bytes ว่างเปล่า');
  }
  
  return { bytes, width: cropW, height: cropH };
}

/** Embed signature image onto page */
export async function stampSignature(pdfBytes, sigImg, opts = {}) {
  // Validate inputs upfront with clear error messages
  if (!(pdfBytes instanceof Uint8Array)) {
    throw new Error(`PDF bytes ต้องเป็น Uint8Array ไม่ใช่ ${typeof pdfBytes}`);
  }
  
  if (!sigImg || !sigImg.bytes || !(sigImg.bytes instanceof Uint8Array)) {
    throw new Error(`Signature image bytes ไม่ถูกต้อง — ต้องเป็น {bytes: Uint8Array, width, height}`);
  }
  
  console.log('📦 Loading PDF...');
  let doc;
  try {
    doc = await PDFDocument.load(pdfBytes);
    console.log('✓ PDF loaded, pages:', doc.getPageCount());
  } catch (e) {
    throw new Error(`โหลด PDF ไม่สำเร็จ: ${e.message}`);
  }
  
  console.log('🖼 Embedding PNG...');
  let sigImage;
  try {
    sigImage = await doc.embedPng(sigImg.bytes);
    console.log('✓ Image embedded:', sigImage.width, 'x', sigImage.height);
  } catch (e) {
    throw new Error(`Embed รูปไม่สำเร็จ: ${e.message}`);
  }
  
  let targetPage;

  if (opts.appendPage) {
    const pw = Math.max(200, sigImg.width * 1.5);
    const ph = Math.max(100, sigImg.height * 1.5);
    targetPage = doc.addPage([pw, ph]);
    console.log('➕ Added new page:', pw, 'x', ph);
  } else {
    // Overlay on last page by default
    targetPage = doc.getPage(doc.getPageCount() - 1);
  }

  const [pageW, pageH] = targetPage.getSize();
  
  // Scale signature nicely (~half page width max)
  const maxWidthFactor = opts.maxWidthFactor ?? 0.5;
  const maxWidth = pageW * maxWidthFactor;
  let scale = Math.min(1, maxWidth / sigImage.width);
  
  const finalW = sigImage.width * scale;
  const finalH = sigImage.height * scale;

  // Position: bottom-right with padding
  const x = opts.position?.x ?? (pageW - finalW - 40);
  const y = opts.position?.y ?? Math.max(30, pageH - finalH - 40);

  targetPage.drawImage(sigImage, { x, y, width: finalW, height: finalH });
  
  console.log('💾 Saving PDF...');
  const result = await doc.save({ useObjectStreams: false });
  console.log('✓ Saved:', result.length, 'bytes');
  
  return result;
}

/** Quick verification */
export function verifyStampApplied(beforeBytes, afterBytes) {
  const lenDelta = afterBytes.length - beforeBytes.length;
  return lenDelta >= 100;
}