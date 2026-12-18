import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'file:///C:/Users/wittawat/projects/pdf-studio/dist/';
const pages = ['index.html', 'sign.html'];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
for (const p of pages) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await page.goto(BASE + p, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500); // let fonts/module JS settle
  const name = p === 'index.html' ? 'pdf-index-fullpage.png' : 'pdf-sign-fullpage.png';
  await page.screenshot({ path: `C:/Users/wittawat/AppData/Local/Temp/${name}`, fullPage: true });
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(`${p}: contentHeight=${h} -> ${name}`);
  await page.close();
}
await browser.close();
console.log('DONE');