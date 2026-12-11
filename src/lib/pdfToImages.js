/**
 * Browser-only: render PDF pages to images via pdf.js + canvas.
 * Not unit-testable in Node (needs DOM + canvas).
 *
 * @param {Uint8Array} bytes - PDF bytes
 * @param {object} [opts]
 * @param {'png'|'jpeg'} [opts.format='png']
 * @param {number} [opts.scale=2] - render scale (2 ≈ 144 dpi, 3 ≈ 216 dpi)
 * @param {'all'|number[]|{from:number,to?:number}} [opts.pages='all']
 * @returns {Promise<Array<{name:string, blob:Blob}>>}
 */
export async function pdfToImages(bytes, opts = {}) {
  const { format = 'png', scale = 2, pages = 'all' } = opts;

  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url,
  ).toString();

  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const total = pdf.numPages;

  let pageList;
  if (pages === 'all' || pages == null) {
    pageList = Array.from({ length: total }, (_, i) => i + 1);
  } else if (Array.isArray(pages)) {
    pageList = pages.filter((p) => Number.isInteger(p) && p >= 1 && p <= total);
  } else if (typeof pages === 'object' && 'from' in pages) {
    const from = Math.max(1, pages.from);
    const to = Math.min(total, pages.to ?? pages.from);
    pageList = [];
    for (let p = from; p <= to; p++) pageList.push(p);
  } else {
    throw new TypeError('pages ต้องเป็น "all", เลขหน้า[], หรือ {from,to}');
  }

  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const results = [];

  for (const pageNum of pageList) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.92));
    results.push({ name: `page-${String(pageNum).padStart(2, '0')}.${ext}`, blob });
  }

  return results;
}