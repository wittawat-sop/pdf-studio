import { PDFDocument } from 'pdf-lib';

async function loadDoc(bytes) {
  return PDFDocument.load(bytes, { ignoreEncryption: true });
}

async function buildFromIndices(src, indices) {
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  for (const page of copied) out.addPage(page);
  return out.save();
}

/**
 * Extract one or more page ranges into separate PDFs.
 * @param {Uint8Array} bytes - source PDF
 * @param {Array<[number, number]>} ranges - 1-based inclusive, e.g. [[1,3],[5,6]]
 * @param {object} [opts]
 * @param {boolean} [opts.combine=false] - merge all extracted ranges into one PDF instead
 * @returns {Promise<Uint8Array[]>}
 */
export async function extractRanges(bytes, ranges, opts = {}) {
  const { combine = false } = opts;
  const src = await loadDoc(bytes);
  const total = src.getPageCount();
  if (!ranges?.length) throw new Error('ไม่ได้ระบุช่วงหน้า');

  const parts = [];
  for (const [start, end] of ranges) {
    const s = Math.max(1, Math.floor(start));
    const e = Math.min(total, Math.floor(end));
    if (s > e) throw new RangeError(`ช่วงหน้าไม่ถูกต้อง: ${start}–${end} (ไฟล์มี ${total} หน้า)`);
    const indices = [];
    for (let p = s; p <= e; p++) indices.push(p - 1);
    parts.push(await buildFromIndices(src, indices));
  }

  if (!combine) return parts;

  const merged = await PDFDocument.create();
  for (const part of parts) {
    const tmp = await PDFDocument.load(part);
    const copied = await merged.copyPages(tmp, tmp.getPageIndices());
    for (const page of copied) merged.addPage(page);
  }
  return [await merged.save()];
}

/**
 * Split a PDF into chunks of N pages.
 * @param {Uint8Array} bytes
 * @param {number} n - pages per chunk
 * @returns {Promise<Uint8Array[]>}
 */
export async function splitEvery(bytes, n) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('จำนวนหน้าต่อไฟล์ต้องเป็นจำนวนเต็ม ≥ 1');
  const src = await loadDoc(bytes);
  const total = src.getPageCount();
  const parts = [];
  for (let start = 0; start < total; start += n) {
    const indices = [];
    for (let p = start; p < Math.min(start + n, total); p++) indices.push(p);
    parts.push(await buildFromIndices(src, indices));
  }
  return parts;
}

/**
 * Reorder pages of a PDF by a 1-based index list.
 * @param {Uint8Array} bytes
 * @param {number[]} order - e.g. [3,1,2]
 * @returns {Promise<Uint8Array>}
 */
export async function reorderPages(bytes, order) {
  const src = await loadDoc(bytes);
  const total = src.getPageCount();
  if (!order?.length) throw new Error('ไม่ได้ระบุลำดับหน้า');
  for (const p of order) {
    if (!Number.isInteger(p) || p < 1 || p > total) {
      throw new RangeError(`ลำดับหน้าไม่ถูกต้อง: ${p} (ไฟล์มี ${total} หน้า)`);
    }
  }
  const indices = order.map((p) => p - 1);
  return buildFromIndices(src, indices);
}