import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { rotatePages } from '../src/lib/rotate.js';
import { createSamplePdf } from './helpers.mjs';

describe('rotatePages', () => {
  it('rotates all pages 90° clockwise', async () => {
    const src = await createSamplePdf({ pages: 3 });
    const out = await rotatePages(src, { angle: 90 });
    const doc = await PDFDocument.load(out);
    for (const page of doc.getPages()) {
      expect(page.getRotation().angle).toBe(90);
    }
  });

  it('rotates only selected pages', async () => {
    const src = await createSamplePdf({ pages: 4 });
    const out = await rotatePages(src, { angle: 180, pages: [1, 3] });
    const doc = await PDFDocument.load(out);
    const angles = doc.getPages().map((p) => p.getRotation().angle);
    expect(angles).toEqual([180, 0, 180, 0]);
  });

  it('supports {from,to} range', async () => {
    const src = await createSamplePdf({ pages: 5 });
    const out = await rotatePages(src, { angle: 270, pages: { from: 2, to: 4 } });
    const doc = await PDFDocument.load(out);
    const angles = doc.getPages().map((p) => p.getRotation().angle);
    expect(angles).toEqual([0, 270, 270, 270, 0]);
  });

  it('accumulates rotation (double 90 = 180)', async () => {
    const src = await createSamplePdf({ pages: 1 });
    const once = await rotatePages(src, { angle: 90 });
    const twice = await rotatePages(once, { angle: 90 });
    const doc = await PDFDocument.load(twice);
    expect(doc.getPage(0).getRotation().angle).toBe(180);
  });

  it('throws on invalid angle', async () => {
    const src = await createSamplePdf({ pages: 1 });
    await expect(rotatePages(src, { angle: 45 })).rejects.toThrow(RangeError);
  });
});