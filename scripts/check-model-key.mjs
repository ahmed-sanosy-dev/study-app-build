// فحص مفتاح الموديل: يتحفظ في المتصفح، يتبعت مع الطلب، والسيرفر يستخدمه فعلًا.
// مفتاح وهمي عن قصد: الرد لازم يبقى رفض من المزوّد نفسه (401/400) مش «مفيش مفتاح».
import puppeteer from 'puppeteer-core';
const base = process.env.BASE || 'http://localhost:3100';
const out = process.env.OUT || '/downloads';
const email = process.env.EMAIL;
const subject = process.env.SUBJECT || '';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
const hide = () => page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((n) => n.remove()));
const shot = async (name) => { await new Promise((r) => setTimeout(r, 400)); await hide().catch(() => {}); await page.screenshot({ path: `${out}/${name}.png` }); };

await page.goto(base + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.type('#email', email);
await page.type('#password', 'testtest12');
await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }), page.click('button[type=submit]')]);

// 1) من غير مفتاح: السؤال لازم يقول «ضيف مفتاحك»
await page.goto(base + '/chat' + (subject ? '?subject=' + subject : ''), { waitUntil: 'domcontentloaded', timeout: 90000 });
await new Promise((r) => setTimeout(r, 800));
await new Promise((r) => setTimeout(r, 1500));
await page.evaluate(() => localStorage.removeItem('model_key')).catch(() => {});
await page.type('input[name=question]', 'البطين الأيسر ليه أقوى؟');
await Promise.all([
  page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }),
  page.click('form button.btn--primary'),
]);
await new Promise((r) => setTimeout(r, 800));
const noKeyText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300));
await shot('key-chat-nokey');

// 2) نحفظ مفتاح وهمي من الإعدادات
await page.goto(base + '/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
await new Promise((r) => setTimeout(r, 800));
const inputs = await page.$$('input[type=password]');
const keyInput = inputs[inputs.length - 1];
await keyInput.type('AIzaSyTESTKEYnotarealkey0000000000000000');
const saveBtn = await page.evaluateHandle(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('احفظ على الجهاز')));
await saveBtn.asElement().click();
await new Promise((r) => setTimeout(r, 600));
const stored = await page.evaluate(() => ({ k: (localStorage.getItem('model_key') || '').slice(0, 6), p: localStorage.getItem('model_provider') }));
const panelText = await page.evaluate(() => {
  const el = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('مفتاح الموديل') || c.textContent.includes('المفتاح بيتحفظ'));
  return el ? el.innerText.replace(/\s+/g, ' ').slice(0, 200) : null;
});
await page.evaluate(() => {
  const el = [...document.querySelectorAll('h2')].find((h) => h.textContent.includes('مفتاح الموديل'));
  if (el) el.scrollIntoView({ block: 'start' });
});
await shot('key-settings');

// 3) نسأل تاني بالمفتاح الوهمي: لازم يوصل للمزوّد ويرجع رفض حقيقي
await page.goto(base + '/chat' + (subject ? '?subject=' + subject : ''), { waitUntil: 'domcontentloaded', timeout: 90000 });
await new Promise((r) => setTimeout(r, 800));
const hintVisible = await page.evaluate(() => document.body.innerText.includes('مفيش مفتاح محفوظ على الجهاز ده'));
await page.type('input[name=question]', 'البطين الأيسر ليه أقوى؟');
await Promise.all([
  page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }),
  page.click('form button.btn--primary'),
]);
await new Promise((r) => setTimeout(r, 1000));
const withKeyText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400));
await shot('key-chat-withkey');

console.log(JSON.stringify({ stored, panelText, hintVisible, noKeyText, withKeyText, errs }, null, 2));
await browser.close();
