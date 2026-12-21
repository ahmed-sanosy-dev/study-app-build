// تسجيل مفتاح دخول حقيقي والدخول بيه، بم authenticator وهمي من Chrome DevTools Protocol.
import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://localhost:3100';
const out = process.env.OUT || '/downloads';
const email = `pk${Date.now()}@test.local`;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message.slice(0, 160)));

const client = await page.createCDPSession();
await client.send('WebAuthn.enable');
const { authenticatorId } = await client.send('WebAuthn.addVirtualAuthenticator', {
  options: {
    protocol: 'ctap2',
    transport: 'internal',
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
    automaticPresenceSimulation: true,
  },
});

const hide = () => page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((n) => n.remove()));
const shot = async (name) => {
  await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 4000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 400));
  await hide().catch(() => {});
  await page.screenshot({ path: `${out}/pk-${name}.png` }).catch(() => {});
};

// 1) حساب جديد
await page.goto(base + '/signup', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForSelector('#full_name', { timeout: 40000 });
await page.type('#full_name', 'تجربة المفتاح');
await page.type('#email', email);
await page.type('#password', 'testtest12');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);
const afterSignup = page.url();

// 2) تسجيل مفتاح من الإعدادات
await page.goto(base + '/settings', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForFunction(() => document.body && document.body.innerText.length > 50, { timeout: 40000 });
await new Promise((r) => setTimeout(r, 800));
const before = await page.evaluate(() => document.body.innerText.includes('مفيش مفاتيح مسجلة'));
const addBtn = await page.evaluateHandle(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('ضيف مفتاح')));
if (addBtn.asElement()) await addBtn.asElement().click();
await new Promise((r) => setTimeout(r, 2500));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 600));
const afterAdd = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/[^.]*مفتاح[^.]*\./g) || []);
await shot('settings-registered');

const creds = await client.send('WebAuthn.getCredentials', { authenticatorId });
const credCount = creds.credentials.length;

// 3) خروج، وبعدها دخول بالمفتاح من صفحة الدخول
await page.evaluate(() => fetch('/api/auth/signout', { method: 'POST' }));
await new Promise((r) => setTimeout(r, 600));
await page.goto(base + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForFunction(() => document.body && document.body.innerText.length > 50, { timeout: 40000 });
await new Promise((r) => setTimeout(r, 400));
await shot('login-button');
const loginBtn = await page.evaluateHandle(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('دخول بمفتاح')));
if (loginBtn.asElement()) await loginBtn.asElement().click();
await new Promise((r) => setTimeout(r, 3000));
const afterLoginUrl = page.url();
await page.goto(base + '/settings', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForFunction(() => document.body && document.body.innerText.length > 50, { timeout: 40000 });
await new Promise((r) => setTimeout(r, 700));
const signedIn = await page.evaluate(() => document.body.innerText.includes('حذف الحساب'));
const keyCount = await page.evaluate(() => (document.body.innerText.match(/(\d+) مفتاح مسجل/) || [])[1] || null);
await shot('after-passkey-login');

// 4) مفتاح غلط: نمسح الاعتماد ونحاول تاني
await client.send('WebAuthn.clearCredentials', { authenticatorId });
await page.evaluate(() => fetch('/api/auth/signout', { method: 'POST' }));
await new Promise((r) => setTimeout(r, 500));
await page.goto(base + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
await page.waitForFunction(() => document.body && document.body.innerText.length > 50, { timeout: 40000 });
await new Promise((r) => setTimeout(r, 400));
const btn2 = await page.evaluateHandle(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('دخول بمفتاح')));
if (btn2.asElement()) await btn2.asElement().click();
await new Promise((r) => setTimeout(r, 2500));
const unknownText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300));
await shot('unknown-key');

console.log(JSON.stringify({ email, afterSignup, before, afterAdd, credCount, afterLoginUrl, signedIn, keyCount, unknownText, errs }, null, 2));
await browser.close();
