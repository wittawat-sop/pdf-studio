import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  generateTestKeyCert,
  parseKeyCert,
  createDetachedSignature,
  verifyDetachedSignature,
  signPdfBytes,
  verifySignedPdfBytes,
} from '../src/lib/pdf-sign.js';
import { createSamplePdf } from './helpers.mjs';

const keyCert = generateTestKeyCert();

describe('PKCS#7 detached signature core', () => {
  it('signs and verifies a roundtrip over arbitrary data', () => {
    const { key, cert } = parseKeyCert(keyCert);
    const data = Buffer.from('hello world'.repeat(100));
    const der = createDetachedSignature(data, key, cert);
    expect(der.length).toBeGreaterThan(0);
    expect(verifyDetachedSignature(data, der, cert)).toBe(true);
  });

  it('fails verification when the data is tampered', () => {
    const { key, cert } = parseKeyCert(keyCert);
    const data = Buffer.from('hello world'.repeat(100));
    const der = createDetachedSignature(data, key, cert);
    const bad = Buffer.from(data);
    bad[5] ^= 0xff;
    expect(verifyDetachedSignature(bad, der, cert)).toBe(false);
  });

  it('fails verification with a different certificate', () => {
    const other = generateTestKeyCert({ cn: 'Impostor' });
    const { key, cert } = parseKeyCert(keyCert);
    const data = Buffer.from('secret data');
    const der = createDetachedSignature(data, key, cert);
    const { cert: otherCert } = parseKeyCert(other);
    // verify against the wrong public key
    expect(verifyDetachedSignature(data, der, otherCert)).toBe(false);
  });
});

describe('PDF signing', () => {
  it('signs a PDF and verifies it', async () => {
    const src = await createSamplePdf({ pages: 2 });
    const signed = await signPdfBytes(src, {
      ...keyCert,
      name: 'Wittawat',
      fieldName: 'Signature1',
    });
    const result = verifySignedPdfBytes(signed);
    expect(result.valid).toBe(true);
    expect(result.subject).toContain('PDF Studio Test Signer');
    expect(result.byteRange[0]).toBe(0);
    expect(result.byteRange[3]).toBe(signed.length);
    // signed file still loads as a valid PDF with the same page count
    const doc = await PDFDocument.load(signed);
    expect(doc.getPageCount()).toBe(2);
  });

  it('Sig dict has proper /M date string, /Name string and wide ByteRange', async () => {
    const src = await createSamplePdf({ pages: 1 });
    const signed = await signPdfBytes(src, { ...keyCert });
    const text = Buffer.from(signed).toString('latin1');
    expect(text).toMatch(/\/M\s*\(D:\d{8}T?\d*Z?\)/);
    expect(text).toMatch(/\/Name\s*\(PDF Studio\)/);
    const br = text.match(/\/ByteRange\s*\[\s*([^\]]*)\]/)[1].trim().split(/\s+/).map(Number);
    expect(br).toHaveLength(4);
    expect(br[0]).toBe(0);
    expect(br[1]).toBeGreaterThan(0); // first segment covers the doc
    expect(br[2]).toBeGreaterThan(br[1]); // Contents comes after segment 1
    expect(br[3]).toBeLessThanOrEqual(Buffer.from(signed).length);
    expect(br[3] - br[2]).toBeGreaterThan(0); // tail segment is non-empty
  });

  it('widget /V and AcroForm /Fields reference the same single Sig object', async () => {
    const src = await createSamplePdf({ pages: 1 });
    const signed = await signPdfBytes(src, { ...keyCert });
    const text = Buffer.from(signed).toString('latin1');
    // exactly one Sig dict
    const sigMatches = text.match(/\/Type\s*\/Sig\b/g) ?? [];
    expect(sigMatches).toHaveLength(1);
    // widget and AcroForm point at the same object number
    const vRef = text.match(/\/V\s*(\d+)\s+0\s+R/);
    const fields = text.match(/\/Fields\s*\[\s*(\d+)\s+0\s+R\s*\]/);
    expect(vRef).not.toBeNull();
    expect(fields).not.toBeNull();
    expect(vRef[1]).toBe(fields[1]);
  });

  it('tampering with signed content breaks verification', async () => {
    const src = await createSamplePdf({ pages: 1 });
    const signed = Buffer.from(await signPdfBytes(src, { ...keyCert }));
    // flip a byte in the middle of the first signed segment (not the dict)
    const br = verifySignedPdfBytes(signed).byteRange;
    const mid = Math.floor(br[1] / 2);
    signed[mid] ^= 0x01;
    expect(verifySignedPdfBytes(signed).valid).toBe(false);
  });
});