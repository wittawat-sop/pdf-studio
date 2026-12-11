/** Generate sample PDFs + images for manual browser testing. Run: npm run samples */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createSamplePdf } from '../test/helpers.mjs';

const out = join(process.cwd(), 'samples');
mkdirSync(out, { recursive: true });

const cases = [
  ['sample-2p.pdf', { pages: 2 }],
  ['sample-5p.pdf', { pages: 5 }],
  ['sample-10p.pdf', { pages: 10 }],
];

for (const [name, opts] of cases) {
  const bytes = await createSamplePdf(opts);
  writeFileSync(join(out, name), bytes);
  console.log(`wrote samples/${name} (${bytes.length} bytes)`);
}

// a couple of PNGs for image→PDF testing
const { makePng } = await import('../test/helpers.mjs');
writeFileSync(join(out, 'img-1.png'), makePng(200, 150, [108, 63, 212]));
writeFileSync(join(out, 'img-2.png'), makePng(200, 150, [158, 108, 248]));
console.log('wrote samples/img-1.png, samples/img-2.png');
console.log('done');