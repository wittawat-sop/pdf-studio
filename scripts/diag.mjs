import { chromium } from 'playwright-core';
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const page = await browser.newPage();
const bad = [];
page.on('response', (r) => { if (r.status() >= 400) bad.push(r.url() + ' -> ' + r.status()); });
await page.goto('http://127.0.0.1:4176/index.html', { waitUntil: 'networkidle' });
console.log('BAD RESPONSES:', JSON.stringify(bad));

// storage sanity
await page.evaluate(() => { localStorage.setItem('__probe__', 'x'); });
console.log('manual probe:', await page.evaluate(() => localStorage.getItem('__probe__')));

// toggle and inspect
await page.click('.lang-toggle');
await page.waitForTimeout(300);
console.log('after click -> stored:', await page.evaluate(() => localStorage.getItem('lang')),
            '| html lang:', await page.evaluate(() => document.documentElement.lang));

// try direct set via module semantics: read what the bundle contains
const src = await page.evaluate(async () => {
  const scripts = [...document.querySelectorAll('script[type=module]')].map(s => s.src);
  return scripts;
});
console.log('module scripts:', JSON.stringify(src));

// reload without clearing -> persistence check
await page.reload({ waitUntil: 'networkidle' });
console.log('after reload -> stored:', await page.evaluate(() => localStorage.getItem('lang')),
            '| html lang:', await page.evaluate(() => document.documentElement.lang),
            '| btn:', await page.evaluate(() => document.querySelector('.lang-toggle')?.textContent));
await browser.close();
console.log('DONE');