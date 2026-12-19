import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';

const OUT = process.env.SCRATCH + '/pdf-shots';
fs.mkdirSync(OUT, { recursive: true });
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:4176/';
const pages = ['index.html', 'compress.html', 'draw-signature.html'];

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });

for (const p of pages) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], logs = [];
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error') errors.push(t);
    else logs.push(t);
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  page.on('requestfailed', (r) => errors.push('NETFAIL: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push('HTTP' + r.status() + ': ' + r.url()); });

  await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  const th = await page.evaluate(() => ({ lang: document.documentElement.lang, btn: document.querySelector('.lang-toggle')?.textContent }));
  await page.screenshot({ path: path.join(OUT, p.replace('.html', '') + '-th.png'), fullPage: true });

  await page.click('.lang-toggle');
  await page.waitForTimeout(600);
  const en = await page.evaluate(() => ({ lang: document.documentElement.lang, btn: document.querySelector('.lang-toggle')?.textContent, stored: localStorage.getItem('lang'), probeAll: Object.fromEntries(Array.from({length: localStorage.length}, (_, i) => [localStorage.key(i), localStorage.getItem(localStorage.key(i))])) }));
  await page.screenshot({ path: path.join(OUT, p.replace('.html', '') + '-en.png'), fullPage: true });

  // persistence: fresh reload via query string (avoid bfcache ambiguity)
  await page.goto(BASE + p + '?v=' + Date.now(), { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const persist = await page.evaluate(() => ({ lang: document.documentElement.lang, btn: document.querySelector('.lang-toggle')?.textContent, stored: localStorage.getItem('lang') }));

  console.log(`\n=== ${p} ===`);
  console.log('TH :', JSON.stringify(th));
  console.log('EN :', JSON.stringify(en));
  console.log('PERSIST:', JSON.stringify(persist));
  console.log('ERRORS(', errors.length, '):', errors.slice(0, 6).join(' | ') || 'none');
  const dbg = logs.filter((l) => l.includes('[I18N-DBG]'));
  console.log('DEBUG LOGS:'); dbg.slice(0, 12).forEach((l) => console.log('  ', l));
  await ctx.close();
}
await browser.close();
console.log('\nDONE. Shots in', OUT);