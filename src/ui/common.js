/** Shared browser helpers: toast, drop-zone binding, page-range parsing. */

export function toast(message, kind = 'info', ms = 3200) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = kind === 'err' ? 'toast err' : 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/**
 * Wire click + drag&drop on an element that contains <input type=file>.
 * @param {HTMLElement} el
 * @param {{onFiles?: (FileList) => void}} opts
 */
export function bindDrop(el, { onFiles } = {}) {
  const input = el.querySelector('input[type="file"]');
  el.addEventListener('click', (e) => {
    if (e.target === input) return;
    input?.click();
  });
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.classList.add('over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('over');
    onFiles?.(e.dataTransfer?.files ?? []);
  });
  input?.addEventListener('change', () => {
    onFiles?.(input.files);
    input.value = '';
  });
}

/**
 * Parse "1-3, 5, 7-9" into [[1,3],[5,5],[7,9]] (1-based inclusive).
 * @throws {Error} Thai message
 */
export function parseRanges(text, total = Infinity) {
  const parts = String(text).split(/[,;]\s*/).filter(Boolean);
  if (!parts.length) throw new Error('ไม่ได้ระบุช่วงหน้า');
  const ranges = [];
  for (const p of parts) {
    const m = p.match(/^(\d+)\s*(?:[-–—]\s*(\d+))?$/);
    if (!m) throw new Error(`รูปแบบไม่ถูกต้อง: "${p}" — ใช้ เช่น 1-3, 5, 7-9`);
    let s = Number(m[1]);
    let e = m[2] ? Number(m[2]) : s;
    if (s > e) [s, e] = [e, s];
    if (s < 1) throw new Error(`เลขหน้าต้องตั้งแต่ 1: "${p}"`);
    if (e > total) throw new Error(`เกินจำนวนหน้า: "${p}" — ไฟล์มี ${total} หน้า`);
    ranges.push([s, e]);
  }
  return ranges;
}

/**
 * Parse "3, 1, 2" into [3,1,2] (1-based).
 * @throws {Error} Thai message
 */
export function parsePageList(text, total = Infinity) {
  const parts = String(text).split(/[,;]\s*/).filter(Boolean);
  if (!parts.length) throw new Error('ไม่ได้ระบุลำดับหน้า');
  const out = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p.trim())) throw new Error(`รูปแบบไม่ถูกต้อง: "${p}"`);
    const n = Number(p);
    if (n < 1 || n > total) throw new Error(`เลขหน้าไม่ถูกต้อง: ${n} — ไฟล์มี ${total} หน้า`);
    out.push(n);
  }
  return out;
}