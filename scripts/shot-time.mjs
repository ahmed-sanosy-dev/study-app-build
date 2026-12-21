// لقطة تقرير الوقت + لقطة كارت المفاتيح بعد التسجيل (التعداد لازم يتحدث).
import puppeteer from 'puppeteer-core';
const base = process.env.BASE || 'http://localhost:3100';
const out = process.env.OUT || '/downloads';
const email = process.env.EMAIL;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120)));
const hide = () => page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((n) => n.remove()));

await page.goto(base + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', email);
await page.type('#password', 'testtest12');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);

await page.goto(base + '/progress', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 800));
const timeText = await page.evaluate(() => {
  const el = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('آخر ٧ أيام'));
  return el ? el.innerText.replace(/\s+/g, ' ').slice(0, 600) : null;
});
await page.evaluate(() => {
  const el = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('آخر ٧ أيام'));
  if (el) el.scrollIntoView({ block: 'start' });
});
await new Promise((r) => setTimeout(r, 400));
await hide();
await page.screenshot({ path: `${out}/p12-time-report.png` });

console.log(JSON.stringify({ timeText, errs }, null, 2));
await browser.close();
