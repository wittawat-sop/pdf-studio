// คัดลอก samples/ ไปยัง dist/ หลัง build (vite build ลบ dist ก่อน)
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'samples');
const dest = join(root, 'dist', 'samples');

if (!existsSync(src)) {
  console.error('ไม่พบโฟลเดอร์ samples/');
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`คัดลอก samples → ${dest}`);