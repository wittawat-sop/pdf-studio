import { chromium } from 'playwright-core';
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const page = await browser.newPage();
const events = [];
page.on('framenavigated', (f) => { if (f === page.mainFrame()) events.push('nav: ' + f.url()); });
await page.exposeFunction('__log__', (s) => console.log('[pg]', s));

await page.goto('http://127.0.0.1:4176/index.html', { waitUntil: 'networkidle' });
const t0 = await page.evaluate(() => JSON.stringify({ len: localStorage.length, lang: localStorage.getItem('lang'), probe: localStorage.getItem('__probe__') }));
console.log('T0 after load:', t0);

await page.evaluate(() => { window.addEventListener('storage', (ev) => window.__log__('storage event key=' + ev.key + ' old=' + ev.oldValue + ' new=' + ev.newValue)); });
await page.evaluate(() => localStorage.setItem('__probe__', 'x'));
console.log('T1 after probe set:', await page.evaluate(() => localStorage.getItem('__probe__')));

await page.click('.lang-toggle');
await page.waitForTimeout(50);
console.log('T2 +50ms:', await page.evaluate(() => JSON.stringify({ lang: localStorage.getItem('lang'), probe: localStorage.getItem('__probe__') })));
await page.waitForTimeout(600);
console.log('T3 +650ms:', await page.evaluate(() => JSON.stringify({ lang: localStorage.getItem('lang'), probe: localStorage.getItem('__probe__') })));

// fresh reload (bypass bfcache via cache-busting query)
await page.goto('http://127.0.0.1:4176/index.html?cb=' + Date.now(), { waitUntil: 'networkidle' });
console.log('T4 fresh goto:', await page.evaluate(() => JSON.stringify({ htmlLang: document.documentElement.lang, stored: localStorage.getItem('lang'), btn: document.querySelector('.lang-toggle')?.textContent })));
await browser.close();
console.log('DONE');