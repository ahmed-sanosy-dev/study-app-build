// اختبار المسار الحقيقي للـOCR من الواجهة: دخول، فتح المحاضرة الممسوحة،
// ضغط «اقرا الصفحات»، والتأكد إن الصفحات بقى فيها نص والتقدم اتقدم.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const gate = JSON.parse(fs.readFileSync('/tmp/gate-state.json', 'utf8'));
const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });

await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
await page.type('input[name="email"]', EMAIL);
await page.type('input[name="password"]', PASSWORD);
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }), page.click('button[type="submit"]')]);
console.log('signed in at', new URL(page.url()).pathname);

await page.goto(APP + '/sources/' + gate.ocrId, { waitUntil: 'networkidle2' });
const before = await page.evaluate(() => ({
  badge: document.querySelector('.badge')?.textContent.trim(),
  caption: document.querySelector('.caption')?.textContent.trim(),
  textRows: Array.from(document.querySelectorAll('.row__sub')).filter((el) => el.textContent.trim().length > 40).length,
}));
console.log('before', JSON.stringify(before));

const [button] = await page.$$('xpath/.//button[contains(., "اقرا الصفحات")]');
if (!button) throw new Error('button not found');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 90000 }), button.click()]);
await new Promise((r) => setTimeout(r, 800));

const after = await page.evaluate(() => ({
  badge: document.querySelector('.badge')?.textContent.trim(),
  caption: document.querySelector('.caption')?.textContent.trim(),
  textRows: Array.from(document.querySelectorAll('.row__sub')).filter((el) => el.textContent.trim().length > 40).length,
  body: document.body.innerText.slice(0, 400),
}));
console.log('after ', JSON.stringify({ badge: after.badge, caption: after.caption, textRows: after.textRows }));
console.log('page text sample:', JSON.stringify(after.body.replace(/\s+/g, ' ').slice(0, 200)));

await page.screenshot({ path: '/tmp/ocr-after.png', fullPage: false });
await browser.close();
process.exit(0);
