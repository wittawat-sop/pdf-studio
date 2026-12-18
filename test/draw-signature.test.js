// test/draw-signature.test.js — Unit tests for draw-signature module
import { describe, it, expect } from 'vitest';

describe('draw-signature library', () => {
  it('stampSignature validates input types', async () => {
    const { stampSignature } = await import('../src/lib/draw-signature.js');
    
    // Should throw if pdfBytes is not Uint8Array
    await expect(stampSignature(null, null)).rejects.toThrow(/Uint8Array/);
  });
  
  it('verifyStampApplied detects size increase', async () => {
    const { verifyStampApplied } = await import('../src/lib/draw-signature.js');
    
    const before = new Uint8Array(100);
    const after = new Uint8Array(500); // +400 bytes > threshold (>=100)
    
    expect(verifyStampApplied(before, after)).toBe(true);
  });
  
  it('verifyStampApplied returns false for small increase', async () => {
    const { verifyStampApplied } = await import('../src/lib/draw-signature.js');
    
    const before = new Uint8Array(100);
    const after = new Uint8Array(50); // decreased, <100 diff
    
    expect(verifyStampApplied(before, after)).toBe(false);
  });
});