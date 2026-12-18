import { PDFDocument } from 'pdf-lib';

/**
 * Compress a single PDF file by re-encoding with object streams and dropping redundant data.
 * @param {Uint8Array} bytes - source PDF bytes
 * @returns {Promise<{compressed: Uint8Array, originalSize: number, newSize: number}>}
 */
export async function compressPdf(bytes) {
  if (!bytes?.length) throw new Error('ไม่มีไฟล์ให้บีบอัด');

  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });

    // Save with object streams (compresses objects into XREF streams — saves space on text-heavy docs)
    const compressedBytes = await doc.save({
      useObjectStreams: true,
      updateMetadata: false,
    });

    // Guard against "compression" making the file larger (already-compressed input).
    if (compressedBytes.length >= bytes.length) {
      return {
        compressed: null, // no win — caller shows message and keeps original
        originalSize: bytes.length,
        newSize: compressedBytes.length,
      };
    }

    return {
      compressed: compressedBytes,
      originalSize: bytes.length,
      newSize: compressedBytes.length,
    };
  } catch (e) {
    throw new Error(`บีบอัดไม่สำเร็จ: ${e?.message ?? e}`);
  }
}