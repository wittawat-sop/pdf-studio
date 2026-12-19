// Verify every i18n key used across ALL html pages exists in BOTH locales.
import { readFileSync, readdirSync } from 'node:fs';

const src = readFileSync('src/ui/i18n.js', 'utf8');
const files = readdirSync('.').filter((f) => f.endsWith('.html'));
const htmlKeys = new Set();
// keys used programmatically in common.js
const commonKeys = ['parse_no_ranges', 'parse_bad_range_fmt', 'parse_page_min', 'parse_page_max', 'parse_no_order', 'parse_bad_token', 'parse_order_invalid'];

for (const f of files) {
  const html = readFileSync(f, 'utf8');
  const re = /data-i18n(?:-html|-placeholder|-title)?="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) htmlKeys.add(m[1]);
}

const bad = [];
for (const k of [...htmlKeys, ...commonKeys]) {
  const n = (src.match(new RegExp(`(?<![A-Za-z0-9_])${k}:\\s*'`, 'g')) || []).length;
  if (n < 2) bad.push(`${k} (count=${n})`);
}
if (bad.length) {
  console.log('MISSING IN ONE/NO LOCALE:', bad.join(', '));
  process.exit(1);
} else {
  console.log(`ALL ${htmlKeys.size + commonKeys.length} keys (${files.length} html pages) present in BOTH locales`);
}