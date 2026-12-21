// تشخيص: إيه اللي بيرجع من مسارات المفاتيح جوه المتصفح، وإيه الخطأ بالظبط.
import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://localhost:3100';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text().slice(0, 300)));
page.on('requestfailed', (r) => logs.push('REQFAIL ' + r.url() + ' ' + r.failure()?.errorText));

const client = await page.createCDPSession();
await client.send('WebAuthn.enable');
await client.send('WebAuthn.addVirtualAuthenticator', {
  options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
});

const email = `dbg${Date.now()}@test.local`;
await page.goto(base + '/signup', { waitUntil: 'networkidle2' });
await page.type('#full_name', 'تشخيص');
await page.type('#email', email);
await page.type('#password', 'testtest12');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);
const url1 = page.url();

const regOpts = await page.evaluate(async () => {
  const res = await fetch('/api/passkeys/register/options', { method: 'POST' });
  const body = await res.text();
  return { status: res.status, body: body.slice(0, 400) };
});

const reg = await page.evaluate(async () => {
  try {
    const mod = await import('/_next/static/chunks/does-not-exist.js').catch(() => null);
    return { mod: !!mod };
  } catch (e) {
    return { err: String(e.message) };
  }
});

// نضغط الزرار فعليًا ونشوف الخطأ المعروض
await page.goto(base + '/settings', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 500));
const btn = await page.evaluateHandle(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('ضيف مفتاح')));
if (btn.asElement()) await btn.asElement().click();
await new Promise((r) => setTimeout(r, 3000));
const pageText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const errMatch = pageText.match(/(مش قادر|Cannot|Error|خطأ|فشل|ماحصلش)[^.]{0,160}/g);

console.log(JSON.stringify({ email, url1, regOpts, reg, errMatch, logs }, null, 2));
await browser.close();
