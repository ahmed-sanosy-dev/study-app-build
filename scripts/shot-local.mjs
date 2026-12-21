import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://127.0.0.1:3100';
const outDir = process.env.OUT || '/downloads/shots';
const routes = (process.env.ROUTES || '/,/library,/plan,/settings').split(',');

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message.slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0, 160)); });

await page.goto(base + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', process.env.EMAIL || 'ahmed@example.com');
await page.type('#password', process.env.PASS || 'study-app-2026');
await Promise.all([
  page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
  page.click('button[type=submit]'),
]);
console.log('AFTER LOGIN:', page.url());

for (const r of routes) {
  try {
    await page.goto(base + r, { waitUntil: 'networkidle2', timeout: 45000 });
    await new Promise((res) => setTimeout(res, 600));
    const txt = await page.evaluate(() => document.body.innerText);
    const file = outDir + (r === '/' ? '/home' : r.replace(/\//g, '_')) + '.png';
    await page.screenshot({ path: file });
    console.log('\n===== ' + r + ' (' + txt.length + ' chars) ' + file);
    console.log(txt.slice(0, 900));
  } catch (e) {
    console.log('\n===== ' + r + ' FAILED: ' + e.message.slice(0, 200));
  }
}
if (errs.length) console.log('\nERRORS:\n' + [...new Set(errs)].slice(0, 12).join('\n'));
await browser.close();
