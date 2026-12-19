// Full i18n test: all 9 pages, TH screenshot -> toggle -> EN screenshot -> reload persistence check.
// Also scans for untranslated leftovers (raw key names / CJK) in EN mode.
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';

const OUT = process.env.SCRATCH + '/pdf-shots-v2';
fs.mkdirSync(OUT, { recursive: true });
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:4176/';
const pages = ['index.html', 'merge.html', 'split.html', 'compress.html', 'convert.html', 'batch.html', 'editor.html', 'sign.html', 'draw-signature.html'];

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
let allErrors = 0;

for (const p of pages) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  page.on('requestfailed', (r) => errors.push('NETFAIL: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) errors.push('HTTP' + r.status() + ': ' + r.url()); });

  const name = p.replace('.html', '');
  await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // TH baseline
  const th = await page.evaluate(() => ({ lang: document.documentElement.lang, btn: document.querySelector('.lang-toggle')?.textContent }));
  await page.screenshot({ path: path.join(OUT, name + '-th.png'), fullPage: true });

  // Toggle to EN
  await page.click('.lang-toggle');
  await page.waitForTimeout(600);
  const en = await page.evaluate(() => ({ lang: document.documentElement.lang, btn: document.querySelector('.lang-toggle')?.textContent, stored: localStorage.getItem('lang') }));
  await page.screenshot({ path: path.join(OUT, name + '-en.png'), fullPage: true });

  // Scan EN DOM for untranslated leftovers: raw key names or CJK glyphs
  const leftover = await page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('body *').forEach((el) => {
      if (el.children.length > 0 && el.tagName !== 'BODY') return; // leaf-ish check below anyway
      const t = (el.textContent || '').trim();
      if (!t) return;
      if (/^[\u4e00-\u9fff\u3040-\u30ff]/.test(t)) bad.push('CJK:' + t.slice(0, 30));
      else if (/^[a-z][a-z0-9_]*$/.test(t) && t.includes('_') && t.length > 3 && !el.querySelector('*')) bad.push('RAWKEY:' + t);
    });
    return [...new Set(bad)].slice(0, 8);
  });

  // Persistence: fresh load with stored EN
  await page.goto(BASE + p + '?v=' + Date.now(), { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const persist = await page.evaluate(() => ({ lang: document.documentElement.lang, btn: document.querySelector('.lang-toggle')?.textContent, stored: localStorage.getItem('lang') }));

  const errs = errors.filter((e) => !/favicon/i.test(e));
  allErrors += errs.length;
  console.log(`=== ${p} ===`);
  console.log('TH :', JSON.stringify(th));
  console.log('EN :', JSON.stringify(en), 'persist:', JSON.stringify(persist));
  console.log('LEFTOVERS:', leftover.length ? leftover.join(' | ') : 'none');
  console.log('ERRORS(', errs.length, '):', errs.slice(0, 4).join(' | ') || 'none');
  await ctx.close();
}
await browser.close();
console.log('\nDONE. Total errors:', allErrors, '| Shots in', OUT);