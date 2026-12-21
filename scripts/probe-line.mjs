import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto('http://localhost:3100/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.type('#email', 'p121797856820@test.local');
await p.type('#password', 'testtest12');
await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded' }), p.click('button[type=submit]')]);
await p.goto('http://localhost:3100/sources/78486df8-7bae-47d5-9480-aa544bb60640', { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise(r => setTimeout(r, 2500));
const out = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('.page-anchor')];
  const list = [rows[0]?.parentElement, ...rows].filter(Boolean).slice(0, 4);
  return list.map((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const be = getComputedStyle(el, '::before');
    return { cls: String(el.className).slice(0,40), x: Math.round(r.x), w: Math.round(r.width), bl: cs.borderLeftWidth, bt: cs.borderTopWidth, ol: cs.outlineWidth, beforeW: be.width + '|' + be.borderLeftWidth + '|' + be.content };
  });
});
console.log(JSON.stringify(out, null, 1));
await b.close();
