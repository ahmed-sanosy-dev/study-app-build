// لقطات نظيفة للشاشات الستة: مكتبة، محاضرة، شات المكتبة، الخطة، تقرير التقدم، الإعدادات.
import puppeteer from 'puppeteer-core';
const base = process.env.BASE || 'http://localhost:3100';
const out = process.env.OUT || '/downloads';
const email = process.env.EMAIL;
const subject = process.env.SUBJECT || '';
const source = process.env.SOURCE || '';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
const hide = () => page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((n) => n.remove()));
const shot = async (name, full = false) => {
  await new Promise((r) => setTimeout(r, 500));
  await hide().catch(() => {});
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
};

await page.goto(base + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.type('#email', email);
await page.type('#password', 'testtest12');
await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }), page.click('button[type=submit]')]);

const shots = [];
const go = async (path, name, full = false) => {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await new Promise((r) => setTimeout(r, waitMs));
  await shot(name, full);
  const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160));
  shots.push({ name, path, text });
};

const waitMs = Number(process.env.WAIT || 1200);
const only = (process.env.SHOTS || 'library,lecture,chat,plan,progress,settings').split(',');
if (only.includes('library')) await go('/library', 'clean-library');
if (only.includes('lecture') && source) await go('/sources/' + source, 'clean-lecture');
if (only.includes('chat')) await go('/chat' + (subject ? '?subject=' + subject : ''), 'clean-chat');
if (only.includes('plan')) await go('/plan', 'clean-plan');
if (only.includes('progress')) await go('/progress', 'clean-progress');
if (only.includes('settings')) await go('/settings', 'clean-settings');

console.log(JSON.stringify({ shots, errs }, null, 2));
await browser.close();
