/**
 * Unit tests for PDF compress module.
 */
import { describe, it, expect } from 'vitest';
import { compressPdf } from '../src/lib/compress.js';
import { createSamplePdf } from './helpers.mjs';

describe('compressPdf', () => {
  it('compresses a multi-page text PDF and returns valid output', async () => {
    const original = await createSamplePdf({ pages: 5, text: 'Test page content for compression test' });
    
    const result = await compressPdf(original);
    
    expect(result).toBeDefined();
    expect(result.originalSize).toBeGreaterThan(0);
    expect(result.newSize).toBeGreaterThanOrEqual(0);
    
    // If we got a compressed version (not null), it should be valid PDF with same page count
    if (result.compressed) {
      const doc = await PDFDocument.load(result.compressed);
      expect(doc.getPageCount()).toBe(5);
    }
  });

  it('throws error for empty input', async () => {
    await expect(compressPdf(new Uint8Array(0))).rejects.toThrow('ไม่มีไฟล์ให้บีบอัด');
    await expect(compressPdf(null)).rejects.toThrow('ไม่มีไฟล์ให้บีบอัด');
  });

  it('handles normal PDF gracefully', async () => {
    const result = await compressPdf(await createSamplePdf());
    expect(result).toBeDefined();
  });

  it('returns null when compression does not help (already small)', async () => {
    const tiny = await createSamplePdf({ pages: 1, text: 'x' });
    const result = await compressPdf(tiny);
    
    // A single-page minimal PDF likely won't shrink further with object streams
    if (result.compressed && result.newSize >= result.originalSize) {
      expect(result.compressed).toBeNull();
    }
  });

  it('handles malformed PDF input', async () => {
    const bad = new TextEncoder().encode('%PDF-1.4 not really a pdf');
    
    await expect(compressPdf(bad)).rejects.toThrow(/บีบอัดไม่สำเร็จ|Failed to parse/i);
  });
});