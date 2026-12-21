import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:3100/login', { waitUntil: 'domcontentloaded' });
await p.type('#email', 'ahmed@example.com');
await p.type('#password', 'study-app-2026');
await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded' }).catch(() => {}), p.click('button[type=submit]')]);
for (const r of ['/progress', '/plan', '/chat', '/drive']) {
  await p.goto('http://127.0.0.1:3100' + r, { waitUntil: 'domcontentloaded' });
  await new Promise((x) => setTimeout(x, 900));
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise((x) => setTimeout(x, 700));
  const f = '/downloads/bottom' + r.replace(/\//g, '_') + '.png';
  await p.screenshot({ path: f });
  console.log('shot', r, f);
}
await b.close();
