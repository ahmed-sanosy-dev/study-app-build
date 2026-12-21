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
await p.goto('http://127.0.0.1:3100/progress', { waitUntil: 'networkidle0' });
await p.reload({ waitUntil: 'networkidle0' });
await new Promise((x) => setTimeout(x, 1200));
const state = await p.evaluate(() => {
  document.querySelectorAll('nextjs-portal').forEach((n) => n.remove());
  const items = [...document.querySelectorAll('.dock a')];
  return items.map((a) => ({
    href: a.getAttribute('href'),
    active: a.className.includes('is-active'),
    bg: getComputedStyle(a).backgroundColor,
  }));
});
console.log(JSON.stringify(state));
await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await new Promise((x) => setTimeout(x, 600));
await p.screenshot({ path: '/downloads/progress-nav-proof.png' });
await b.close();
