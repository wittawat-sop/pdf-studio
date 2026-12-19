import { chromium } from 'playwright-core';
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://127.0.0.1:4176/index.html', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.click('.lang-toggle');
await page.waitForTimeout(300);
const dump = await page.evaluate(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out[k] = localStorage.getItem(k); }
  return out;
});
console.log('STORAGE DUMP AFTER CLICK:', JSON.stringify(dump));
await browser.close();