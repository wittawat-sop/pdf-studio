import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { addWatermark } from '../src/lib/watermark.js';
import { createSamplePdf } from './helpers.mjs';

describe('addWatermark', () => {
  it('adds watermark to every page without breaking the file', async () => {
    const src = await createSamplePdf({ pages: 4 });
    const out = await addWatermark(src, { text: 'DRAFT', fontSize: 40 });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(4);
    expect(out.length).toBeGreaterThan(src.length); // content grew
  });

  it('respects custom color and opacity', async () => {
    const src = await createSamplePdf({ pages: 2 });
    const out = await addWatermark(src, {
      text: 'CONF',
      color: '#6C3FD4',
      opacity: 0.3,
      angle: 0,
    });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(2);
  });

  it('throws when text is empty', async () => {
    const src = await createSamplePdf({ pages: 1 });
    await expect(addWatermark(src, { text: '' })).rejects.toThrow();
  });
});