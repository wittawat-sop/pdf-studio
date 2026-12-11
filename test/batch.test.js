import { describe, it, expect } from 'vitest';
import { runBatch } from '../src/lib/batch.js';
import { createSamplePdf } from './helpers.mjs';

describe('runBatch', () => {
  it('processes every file and reports progress', async () => {
    const files = [
      { name: 'a.pdf', bytes: await createSamplePdf({ pages: 2 }) },
      { name: 'b.pdf', bytes: await createSamplePdf({ pages: 3 }) },
      { name: 'c.pdf', bytes: await createSamplePdf({ pages: 1 }) },
    ];
    const progress = [];
    const results = await runBatch(
      files,
      async (bytes) => bytes, // identity
      (done, total) => progress.push([done, total]),
    );
    expect(results).toHaveLength(3);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(progress).toEqual([[1, 3], [2, 3], [3, 3]]);
  });

  it('collects errors without stopping the batch', async () => {
    const files = [
      { name: 'good.pdf', bytes: await createSamplePdf({ pages: 1 }) },
      { name: 'bad.pdf', bytes: new Uint8Array([1, 2, 3]) }, // not a PDF
      { name: 'good2.pdf', bytes: await createSamplePdf({ pages: 2 }) },
    ];
    const results = await runBatch(files, async (bytes) => {
      // force a parse to fail on garbage
      const { PDFDocument } = await import('pdf-lib');
      await PDFDocument.load(bytes);
      return bytes;
    });
    expect(results[0].ok).toBe(true);
    expect(results[1].ok).toBe(false);
    expect(results[1].error).toBeTruthy();
    expect(results[2].ok).toBe(true);
  });

  it('throws on empty queue', async () => {
    await expect(runBatch([], async () => null)).rejects.toThrow();
  });
});