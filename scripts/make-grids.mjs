// One grid sheet per language: all 9 pages stacked, from the freshest pdf-shots-v2 PNGs.
import { chromium } from 'playwright-core';
import fs from 'fs';

const SRC = process.env.SCRATCH + '/pdf-shots-v2';
const OUT = process.env.SCRATCH + '/pdf-grids';
fs.mkdirSync(OUT, { recursive: true });
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const pages = ['index', 'merge', 'split', 'compress', 'convert', 'batch', 'editor', 'sign', 'draw-signature'];

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
for (const lang of ['th', 'en']) {
  const items = pages.map(p =>
    `<div class="card"><div class="lbl">${p}.html · ${lang.toUpperCase()}</div><img src="file:///${(SRC + '/' + p + '-' + lang + '.png').replace(/\\/g, '/')}"></div>`
  ).join('\n');
  const htmlPath = OUT + `/grid-${lang}.html`;
  fs.writeFileSync(htmlPath, `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>body{margin:0;background:#111;font-family:sans-serif}
h1{color:#fff;text-align:center;padding:24px 0 8px;margin:0;font-size:28px}
.card{width:920px;margin:12px auto;background:#fff;border-radius:8px;overflow:hidden}
.lbl{background:#6C5CE7;color:#fff;padding:6px 12px;font-size:14px;letter-spacing:.5px}
img{width:100%;display:block}</style></head>
<body><h1>PDF Studio — full i18n test · ${lang.toUpperCase()}</h1>${items}</body></html>`);
  const page = await browser.newPage({ viewport: { width: 980, height: 1200 } });
  await page.goto('file:///' + htmlPath.replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + `/grid-${lang}.png`, fullPage: true });
  console.log('grid', lang, fs.statSync(OUT + `/grid-${lang}.png`).size, 'bytes');
  await page.close();
}
await browser.close();
console.log('GRIDS DONE in', OUT);