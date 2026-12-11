import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { imagesToPdf } from '../src/lib/imagesToPdf.js';
import { makePng } from './helpers.mjs';

describe('imagesToPdf', () => {
  it('puts one image per page, sized to the image', async () => {
    const pngs = [makePng(64, 48), makePng(32, 32), makePng(100, 100)];
    const out = await imagesToPdf(pngs.map((bytes) => ({ bytes, type: 'png' })));
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);

    const sizes = doc.getPages().map((p) => {
      const { width, height } = p.getSize();
      return [Math.round(width), Math.round(height)];
    });
    expect(sizes).toEqual([[64, 48], [32, 32], [100, 100]]);
  });

  it('throws on unsupported type', async () => {
    await expect(imagesToPdf([{ bytes: makePng(8, 8), type: 'gif' }])).rejects.toThrow();
  });

  it('throws on empty list', async () => {
    await expect(imagesToPdf([])).rejects.toThrow();
  });
});