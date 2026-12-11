import { PDFDocument } from 'pdf-lib';

/**
 * Combine images into a single PDF — one image per page, page sized to the image.
 * @param {Array<{bytes: Uint8Array, type: 'png'|'jpg'}>} images
 * @returns {Promise<Uint8Array>}
 */
export async function imagesToPdf(images) {
  if (!images?.length) throw new Error('ไม่มีรูปให้สร้าง PDF');
  const doc = await PDFDocument.create();

  for (const img of images) {
    let embedded;
    if (img.type === 'png') embedded = await doc.embedPng(img.bytes);
    else if (img.type === 'jpg' || img.type === 'jpeg') embedded = await doc.embedJpg(img.bytes);
    else throw new Error(`รูปแบบไม่รองรับ: ${img.type} (รองรับ PNG, JPG)`);

    const { width, height } = embedded.scale(1);
    const page = doc.addPage([width, height]);
    page.drawImage(embedded, { x: 0, y: 0, width, height });
  }

  return doc.save();
}