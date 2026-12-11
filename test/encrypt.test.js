import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { encryptPdf, decryptPdf, isEncryptedPdf } from '../src/lib/encrypt.js';
import { createSamplePdf } from './helpers.mjs';

describe('encrypt / decrypt', () => {
  it('encrypts a PDF and marks it as encrypted', async () => {
    const src = await createSamplePdf({ pages: 2 });
    const enc = await encryptPdf(src, { userPassword: 's3cret' });
    expect(await isEncryptedPdf(enc)).toBe(true);
    expect(await isEncryptedPdf(src)).toBe(false);
  });

  it('encrypted file decrypts with the correct password', async () => {
    const src = await createSamplePdf({ pages: 3 });
    const enc = await encryptPdf(src, { userPassword: 's3cret' });
    const dec = await decryptPdf(enc, 's3cret');
    const doc = await PDFDocument.load(dec); // no password needed now
    expect(doc.getPageCount()).toBe(3);
    expect(await isEncryptedPdf(dec)).toBe(false);
  });

  it('wrong password throws', async () => {
    const src = await createSamplePdf({ pages: 1 });
    const enc = await encryptPdf(src, { userPassword: 'right' });
    await expect(decryptPdf(enc, 'wrong')).rejects.toThrow();
  });

  it('decrypt without password throws', async () => {
    const src = await createSamplePdf({ pages: 1 });
    const enc = await encryptPdf(src, { userPassword: 'pw123' });
    await expect(decryptPdf(enc, '')).rejects.toThrow();
  });

  it('encrypt without user password throws', async () => {
    const src = await createSamplePdf({ pages: 1 });
    await expect(encryptPdf(src, {})).rejects.toThrow();
  });

  it('owner password and permissions are accepted', async () => {
    const src = await createSamplePdf({ pages: 2 });
    const enc = await encryptPdf(src, {
      userPassword: 'user1',
      ownerPassword: 'own1',
      permissions: { allowPrinting: false, allowCopying: false },
    });
    const dec = await decryptPdf(enc, 'user1');
    expect((await PDFDocument.load(dec)).getPageCount()).toBe(2);
  });
});