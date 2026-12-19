import { chromium } from 'playwright-core';
import fs from 'fs';

const OUT = process.env.SCRATCH + '/pdf-shots';
fs.mkdirSync(OUT, { recursive: true });
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:4176/';

const pages = ['index.html', 'compress.html', 'draw-signature.html'];
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });

for (const p of pages) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => errors.push('netfail: ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http' + r.status() + ': ' + r.url()); });

  // TH pass (fresh localStorage)
  await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800); // fonts settle
  const thLang = await page.evaluate(() => document.documentElement.lang);
  const thLabel = await page.evaluate(() => document.querySelector('.lang-toggle')?.textContent);
  await page.screenshot({ path: `${OUT}/${p.split('.')[0]}-th.png`, fullPage: true });

  // Click toggle -> EN
  const clickErr = [];
  page.on('pageerror', (e) => clickErr.push(e.message));
  await page.click('.lang-toggle');
  await page.waitForTimeout(500);
  const enLang = await page.evaluate(() => document.documentElement.lang);
  const enLabel = await page.evaluate(() => document.querySelector('.lang-toggle')?.textContent);
  const stored = await page.evaluate(() => localStorage.getItem('lang'));
  await page.screenshot({ path: `${OUT}/${p.split('.')[0]}-en.png`, fullPage: true });

  console.log(`[${p}] loadErrors=${errors.length} clickErrors=${clickErr.length} | TH: lang=${thLang} btn="${thLabel}" -> EN: lang=${enLang} btn="${enLabel}" stored=${stored}`);
  if (errors.length) console.log('  ERRORS:', errors.slice(0, 5).join('\n         '));
  if (clickErr.length) console.log('  CLICKERR:', clickErr.join('; '));
  await ctx.close();
}

// Persistence check: reload in EN after switching
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const pg = await ctx2.newPage();
await pg.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
const persisted = await pg.evaluate(() => ({ lang: document.documentElement.lang, btn: document.querySelector('.lang-toggle')?.textContent }));
console.log('[persist] after-reload:', JSON.stringify(persisted));
await browser.close();
console.log('DONE');