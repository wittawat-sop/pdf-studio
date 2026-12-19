// Build side-by-side TH|EN collage per page from pdf-shots-v2 PNGs, then full-page screenshot via Chrome headless.
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';

const SRC = process.env.SCRATCH + '/pdf-shots-v2';
const OUT = process.env.SCRATCH + '/pdf-collages';
fs.mkdirSync(OUT, { recursive: true });
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const pages = ['index', 'merge', 'split', 'compress', 'convert', 'batch', 'editor', 'sign', 'draw-signature'];

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
for (const p of pages) {
  const thP = path.join(SRC, p + '-th.png');
  const enP = path.join(SRC, p + '-en.png');
  if (!fs.existsSync(thP) || !fs.existsSync(enP)) { console.log('SKIP missing', p); continue; }
  const htmlPath = path.join(OUT, 'tmp-' + p + '.html');
  fs.writeFileSync(htmlPath, `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>body{margin:0;background:#fff;display:flex}img{width:640px;display:block}</style></head>
<body><img src="file:///${thP.replace(/\\/g, '/')}"><img src="file:///${enP.replace(/\\/g, '/')}"></body></html>`);
  const page = await browser.newPage({ viewport: { width: 2560, height: 1200 } });
  await page.goto('file:///' + htmlPath.replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, p + '-pair.png'), fullPage: true });
  console.log('collage', p, fs.statSync(path.join(OUT, p + '-pair.png')).size, 'bytes');
  await page.close();
}
await browser.close();
console.log('COLLAGES DONE in', OUT);