import puppeteer from 'puppeteer-core';
const base = process.env.BASE || 'http://localhost:3100';
const email = process.env.EMAIL || 'ci@test.local';
const pass = process.env.PASS || 'testtest12';
const src = process.env.SRC;

const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto(base + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.type('#email', email);
await p.type('#password', pass);
await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }), p.click('button[type=submit]')]);
await p.goto(base + '/sources/' + src, { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise((r) => setTimeout(r, 3000));

const box = await p.evaluate(() => {
  const card = document.querySelector('.page-anchor').closest('.card');
  const r = card.getBoundingClientRect();
  return { x: Math.max(0, r.left - 6), y: Math.max(0, r.top - 6), width: 60, height: Math.min(420, r.height + 12) };
});

await p.screenshot({ path: '/downloads/line-before.png', clip: box });
await p.evaluate(() => {
  const card = document.querySelector('.page-anchor').closest('.card');
  card.style.boxShadow = 'none';
});
await new Promise((r) => setTimeout(r, 300));
await p.screenshot({ path: '/downloads/line-noshadow.png', clip: box });
await p.evaluate(() => {
  const card = document.querySelector('.page-anchor').closest('.card');
  card.style.border = 'none';
});
await new Promise((r) => setTimeout(r, 300));
await p.screenshot({ path: '/downloads/line-noborder.png', clip: box });
console.log(JSON.stringify({ box, ok: true }));
await b.close();
