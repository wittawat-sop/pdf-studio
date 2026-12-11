// PDF encryption — uses @pdfsmaller/pdf-encrypt (AES-256 /V5 /R6, WebCrypto)
// and @pdfsmaller/pdf-decrypt. pdf-lib itself has NO encryption support
// (verified against 1.17.1 — save({userPassword}) is silently ignored).
import { encryptPDF } from '@pdfsmaller/pdf-encrypt';
import { decryptPDF, isEncrypted } from '@pdfsmaller/pdf-decrypt';

/**
 * Encrypt a PDF with a user password (+ optional owner password / permissions).
 * @param {Uint8Array} bytes - source PDF bytes
 * @param {object} opts
 * @param {string} opts.userPassword - required to open
 * @param {string} [opts.ownerPassword] - defaults to userPassword
 * @param {object} [opts.permissions] - e.g. { allowPrinting: false, allowCopying: false }
 * @returns {Promise<Uint8Array>} encrypted PDF bytes
 */
export async function encryptPdf(bytes, { userPassword, ownerPassword, permissions } = {}) {
  if (!userPassword) throw new Error('ต้องระบุรหัสผ่านสำหรับเปิดไฟล์');
  const opts = { ...(permissions ?? {}) };
  if (ownerPassword) opts.ownerPassword = ownerPassword;
  return encryptPDF(bytes, userPassword, opts);
}

/**
 * Decrypt a password-protected PDF.
 * @param {Uint8Array} bytes - encrypted PDF bytes
 * @param {string} password
 * @returns {Promise<Uint8Array>} decrypted PDF bytes
 */
export async function decryptPdf(bytes, password) {
  if (!password) throw new Error('ต้องระบุรหัสผ่าน');
  return decryptPDF(bytes, password);
}

/** @returns {Promise<boolean>} true if the file is encrypted */
export async function isEncryptedPdf(bytes) {
  const info = await isEncrypted(bytes);
  return Boolean(info?.encrypted);
}