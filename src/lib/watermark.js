import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/**
 * Add a diagonal (or straight) text watermark to every page.
 * @param {Uint8Array} bytes
 * @param {object} [opts]
 * @param {string} [opts.text='CONFIDENTIAL']
 * @param {number} [opts.fontSize=48]
 * @param {string} [opts.color='#000000'] - hex
 * @param {number} [opts.opacity=0.15]
 * @param {number} [opts.angle=-30] - degrees, negative = counter-clockwise
 * @param {Uint8Array} [opts.fontBytes] - custom TTF bytes (required for Thai text)
 * @returns {Promise<Uint8Array>}
 */
export async function addWatermark(bytes, opts = {}) {
  const {
    text = 'CONFIDENTIAL',
    fontSize = 48,
    color = '#000000',
    opacity = 0.15,
    angle = -30,
    fontBytes = null,
  } = opts;
  if (!text) throw new Error('ต้องระบุข้อความลายน้ำ');

  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = fontBytes
    ? await doc.embedFont(fontBytes)
    : await doc.embedFont(StandardFonts.Helvetica);

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    page.drawText(text, {
      x: (width - textWidth) / 2,
      y: height / 2 - fontSize / 2,
      size: fontSize,
      font,
      color: hexToRgb(color),
      opacity,
      rotate: degrees(angle),
    });
  }

  return doc.save();
}