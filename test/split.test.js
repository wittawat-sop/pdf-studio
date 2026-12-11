import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { extractRanges, splitEvery, reorderPages } from '../src/lib/split.js';
import { createSamplePdf } from './helpers.mjs';

describe('extractRanges', () => {
  it('extracts a single range', async () => {
    const src = await createSamplePdf({ pages: 6 });
    const parts = await extractRanges(src, [[2, 4]]);
    expect(parts).toHaveLength(1);
    const doc = await PDFDocument.load(parts[0]);
    expect(doc.getPageCount()).toBe(3);
  });

  it('extracts multiple ranges into separate files', async () => {
    const src = await createSamplePdf({ pages: 10 });
    const parts = await extractRanges(src, [[1, 2], [5, 7], [9, 10]]);
    expect(parts).toHaveLength(3);
    const counts = [];
    for (const p of parts) counts.push((await PDFDocument.load(p)).getPageCount());
    expect(counts).toEqual([2, 3, 2]);
  });

  it('combines ranges into one file when combine=true', async () => {
    const src = await createSamplePdf({ pages: 8 });
    const parts = await extractRanges(src, [[1, 2], [6, 8]], { combine: true });
    expect(parts).toHaveLength(1);
    const doc = await PDFDocument.load(parts[0]);
    expect(doc.getPageCount()).toBe(5);
  });

  it('clamps out-of-range indices', async () => {
    const src = await createSamplePdf({ pages: 3 });
    const parts = await extractRanges(src, [[2, 99]]);
    const doc = await PDFDocument.load(parts[0]);
    expect(doc.getPageCount()).toBe(2); // pages 2-3
  });

  it('throws on invalid range', async () => {
    const src = await createSamplePdf({ pages: 3 });
    await expect(extractRanges(src, [[3, 1]])).rejects.toThrow(RangeError);
  });
});

describe('splitEvery', () => {
  it('splits 9 pages into chunks of 3', async () => {
    const src = await createSamplePdf({ pages: 9 });
    const parts = await splitEvery(src, 3);
    expect(parts).toHaveLength(3);
    for (const p of parts) {
      expect((await PDFDocument.load(p)).getPageCount()).toBe(3);
    }
  });

  it('last chunk is smaller when not divisible', async () => {
    const src = await createSamplePdf({ pages: 7 });
    const parts = await splitEvery(src, 3);
    expect(parts).toHaveLength(3);
    expect((await PDFDocument.load(parts[2])).getPageCount()).toBe(1);
  });

  it('throws on n < 1', async () => {
    const src = await createSamplePdf({ pages: 2 });
    await expect(splitEvery(src, 0)).rejects.toThrow(RangeError);
  });
});

describe('reorderPages', () => {
  it('reorders pages', async () => {
    const src = await createSamplePdf({ pages: 4 });
    const out = await reorderPages(src, [3, 1, 2, 4]);
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(4);
  });

  it('throws on out-of-range index', async () => {
    const src = await createSamplePdf({ pages: 2 });
    await expect(reorderPages(src, [1, 5])).rejects.toThrow(RangeError);
  });
});