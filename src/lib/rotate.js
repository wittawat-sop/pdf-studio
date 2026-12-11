import { PDFDocument, degrees } from 'pdf-lib';

const VALID_ANGLES = [90, 180, 270, -90, -180, -270];

function resolveIndices(pages, total) {
  if (pages === 'all' || pages == null) return Array.from({ length: total }, (_, i) => i);
  if (Array.isArray(pages)) {
    const set = new Set();
    for (const p of pages) {
      if (!Number.isInteger(p) || p < 1 || p > total) {
        throw new RangeError(`เลขหน้าไม่ถูกต้อง: ${p}`);
      }
      set.add(p - 1);
    }
    return [...set].sort((a, b) => a - b);
  }
  if (typeof pages === 'object' && 'from' in pages) {
    const from = Math.max(1, pages.from);
    const to = Math.min(total, pages.to ?? pages.from);
    const out = [];
    for (let p = from; p <= to; p++) out.push(p - 1);
    return out;
  }
  throw new TypeError('pages ต้องเป็น "all", เลขหน้า[], หรือ {from,to}');
}

/**
 * Rotate pages of a PDF.
 * @param {Uint8Array} bytes
 * @param {object} [opts]
 * @param {number} [opts.angle=90] - clockwise degrees: 90, 180, 270 (negatives allowed)
 * @param {'all'|number[]|{from:number,to?:number}} [opts.pages='all']
 * @returns {Promise<Uint8Array>}
 */
export async function rotatePages(bytes, opts = {}) {
  const { angle = 90, pages = 'all' } = opts;
  if (!VALID_ANGLES.includes(angle)) throw new RangeError('angle ต้องเป็น ±90, ±180 หรือ ±270');

  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const indices = resolveIndices(pages, doc.getPageCount());

  for (const i of indices) {
    const page = doc.getPage(i);
    const current = page.getRotation().angle;
    page.setRotation(degrees(((current + angle) % 360 + 360) % 360));
  }

  return doc.save();
}