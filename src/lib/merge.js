import { PDFDocument, PageSizes } from 'pdf-lib';

/**
 * Merge multiple PDF files into a single document.
 * @param {Uint8Array[]} fileBytes - PDF bytes in list order
 * @param {object} [opts]
 * @param {'list'|'reverse'} [opts.order='list'] - page ordering
 * @param {number} [opts.blankEvery=0] - insert a blank page after every N docs (0 = off)
 * @returns {Promise<Uint8Array>} merged PDF bytes
 */
export async function mergePdfs(fileBytesList, opts = {}) {
  const { order = 'list', blankEvery = 0 } = opts;
  if (!fileBytesList?.length) throw new Error('ไม่มีไฟล์ให้รวม');

  const docs = [];
  for (const bytes of fileBytesList) {
    docs.push(await PDFDocument.load(bytes, { ignoreEncryption: true }));
  }

  const seq = order === 'reverse' ? [...docs].reverse() : docs;
  const out = await PDFDocument.create();

  for (let i = 0; i < seq.length; i++) {
    if (blankEvery > 0 && i > 0 && i % blankEvery === 0) {
      const last = out.getPages()[out.getPageCount() - 1];
      const { width, height } = last.getSize();
      out.addPage([width, height]);
    }
    const copied = await out.copyPages(seq[i], seq[i].getPageIndices());
    for (const page of copied) out.addPage(page);
  }

  return out.save();
}