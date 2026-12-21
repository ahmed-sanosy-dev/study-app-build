import puppeteer from 'puppeteer-core';
const base = 'http://127.0.0.1:3100';
const routes = ['/', '/exams', '/plan', '/progress', '/chat', '/drive'];
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--disable-extensions', '--js-flags=--max-old-space-size=256'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.goto(base + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.type('#email', 'ahmed@example.com');
await page.type('#password', 'study-app-2026');
await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {}), page.click('button[type=submit]')]);
for (const r of routes) {
  try {
    await page.goto(base + r, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await new Promise((res) => setTimeout(res, 1200));
    const file = '/downloads/shots' + (r === '/' ? '/home' : r.replace(/\//g, '_')) + '.png';
    await page.screenshot({ path: file, fullPage: true });
    const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 120));
    console.log('OK', r, file, '|', t);
  } catch (e) {
    console.log('FAIL', r, e.message.slice(0, 120));
  }
}
await browser.close();
