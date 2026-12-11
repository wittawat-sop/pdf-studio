/**
 * Run one operation across many files locally, with progress reporting.
 * Each file is independent: one failure never stops the batch.
 *
 * @param {Array<{name:string, bytes:Uint8Array}>} files
 * @param {(bytes:Uint8Array, file:{name:string}) => Promise<Uint8Array>} operation
 * @param {(done:number, total:number, file:{name:string}) => void} [onProgress]
 * @returns {Promise<Array<{file:string, ok:boolean, bytes?:Uint8Array, error?:string}>>}
 */
export async function runBatch(files, operation, onProgress = () => {}) {
  if (!files?.length) throw new Error('ไม่มีไฟล์ในคิว');
  const results = [];
  let done = 0;

  for (const file of files) {
    try {
      const bytes = await operation(file.bytes, file);
      results.push({ file: file.name, ok: true, bytes });
    } catch (err) {
      results.push({ file: file.name, ok: false, error: String(err?.message ?? err) });
    }
    done++;
    onProgress(done, files.length, file);
  }

  return results;
}