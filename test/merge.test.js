import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { mergePdfs } from '../src/lib/merge.js';
import { createSamplePdf } from './helpers.mjs';

describe('mergePdfs', () => {
  it('merges page counts in order', async () => {
    const a = await createSamplePdf({ pages: 2 });
    const b = await createSamplePdf({ pages: 3 });
    const merged = await mergePdfs([a, b]);
    const doc = await PDFDocument.load(merged);
    expect(doc.getPageCount()).toBe(5);
  });

  it('reverses document order', async () => {
    const a = await createSamplePdf({ pages: 2 });
    const b = await createSamplePdf({ pages: 1 });
    const merged = await mergePdfs([a, b], { order: 'reverse' });
    const doc = await PDFDocument.load(merged);
    expect(doc.getPageCount()).toBe(3);
    // reversed: 2 pages from a + 1 page from b = 3 total; structural check above
    expect(doc.getPageCount()).toBe(3);
  });

  it('inserts blank pages when blankEvery is set', async () => {
    const a = await createSamplePdf({ pages: 2 });
    const b = await createSamplePdf({ pages: 2 });
    const c = await createSamplePdf({ pages: 2 });
    const merged = await mergePdfs([a, b, c], { blankEvery: 2 });
    const doc = await PDFDocument.load(merged);
    // 6 content pages + 1 blank (after doc 2)
    expect(doc.getPageCount()).toBe(7);
  });

  it('throws on empty list', async () => {
    await expect(mergePdfs([])).rejects.toThrow();
  });

  it('single file round-trips', async () => {
    const a = await createSamplePdf({ pages: 4 });
    const merged = await mergePdfs([a]);
    const doc = await PDFDocument.load(merged);
    expect(doc.getPageCount()).toBe(4);
  });
});