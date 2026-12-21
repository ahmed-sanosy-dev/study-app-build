// جزء 2: هل السؤال بيستخدم المفتاح المحفوظ فعلًا؟ مفتاح وهمي ⇒ رفض من المزوّد مش «مفيش مفتاح».
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const base = process.env.BASE || 'http://localhost:3100';
const out = process.env.OUT || '/downloads';
const subject = process.env.SUBJECT || '';
const cookie = fs.readFileSync('/tmp/cookie.txt', 'utf8').trim();
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const hide = () => page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((n) => n.remove()));
await page.setCookie({ name: 'r0_session', value: cookie, domain: 'localhost', path: '/' });

await page.goto(base + '/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
await new Promise((r) => setTimeout(r, 1500));
await page.evaluate(() => { localStorage.setItem('model_provider', 'gemini'); localStorage.setItem('model_key', 'AIzaSyTESTKEYnotarealkey0000000000000000'); });

await page.goto(base + '/chat' + (subject ? '?subject=' + subject : ''), { waitUntil: 'domcontentloaded', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
const hint = await page.evaluate(() => document.body.innerText.includes('مفيش مفتاح محفوظ على الجهاز ده'));
await page.type('input[name=question]', 'البطين الأيسر ليه أقوى من الأيمن؟');
const t0 = Date.now();
await Promise.all([
  page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 95000 }).catch(() => {}),
  page.click('form button.btn--primary'),
]);
await new Promise((r) => setTimeout(r, 1500));
const elapsed = Math.round((Date.now() - t0) / 1000);
const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 500));
await hide().catch(() => {});
await page.screenshot({ path: `${out}/key-chat-ask.png` });
console.log(JSON.stringify({ hintBeforeAsk: hint, elapsedSeconds: elapsed, text }, null, 2));
await browser.close();
