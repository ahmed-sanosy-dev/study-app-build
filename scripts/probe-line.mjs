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

const out = await p.evaluate(() => {
  const pick = (el, name) => {
    const cs = getComputedStyle(el);
    const before = getComputedStyle(el, '::before');
    const after = getComputedStyle(el, '::after');
    const r = el.getBoundingClientRect();
    return {
      name,
      x: Math.round(r.left * 10) / 10,
      w: Math.round(r.width),
      borderLeft: cs.borderLeftWidth + ' ' + cs.borderLeftStyle + ' ' + cs.borderLeftColor,
      borderInlineStart: cs.borderInlineStartWidth + ' ' + cs.borderInlineStartStyle,
      outline: cs.outlineWidth + ' ' + cs.outlineStyle,
      boxShadow: cs.boxShadow,
      before: { content: before.content, bl: before.borderLeftWidth, bs: before.boxShadow, bg: before.backgroundImage.slice(0, 50), left: before.left, w: before.width },
      after: { content: after.content, bl: after.borderLeftWidth, bs: after.boxShadow, left: after.left },
    };
  };
  const list = [document.documentElement, document.body];
  for (const sel of ['.app', '.frame', '.app__main', '.desk-grid']) {
    const el = document.querySelector(sel);
    if (el) list.push(el);
  }
  return list.map((el, i) => pick(el, el === document.documentElement ? 'html' : el === document.body ? 'body' : el.className || 'el' + i));
});
console.log(JSON.stringify(out, null, 1));
await b.close();
