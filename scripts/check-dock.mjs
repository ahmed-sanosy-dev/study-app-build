import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:3100/login', { waitUntil: 'networkidle0' });
await p.type('#email', 'ahmed@example.com');
await p.type('#password', 'study-app-2026');
await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), p.click('button[type=submit]')]);
for (const r of ['/progress', '/chat']) {
  await p.goto('http://127.0.0.1:3100' + r, { waitUntil: 'networkidle0' });
  await p.reload({ waitUntil: 'networkidle0' });
  const dock = await p.evaluate(() =>
    [...document.querySelectorAll('.dock a')].map((a) => a.getAttribute('href') + '=' + (a.className.includes('is-active') ? 'ACTIVE' : '-'))
  );
  console.log(r, 'dock:', dock.join(' '));
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise((x) => setTimeout(x, 500));
  await p.screenshot({ path: '/downloads/fixed' + r.replace(/\//g, '_') + '.png' });
}
await b.close();
