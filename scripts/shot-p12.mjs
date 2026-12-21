import puppeteer from 'puppeteer-core';
const base = process.env.BASE || 'http://127.0.0.1:3100';
const out = process.env.OUT || '/downloads';
const email = process.env.EMAIL;
const subject = process.env.SUBJECT || '';
const tag = process.env.TAG || 'p12';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message.slice(0, 120)));
const hide = () => page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((n) => n.remove()));
const shot = async (name) => { await hide(); await page.screenshot({ path: `${out}/${tag}-${name}.png` }); };

await page.goto(base + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', email);
await page.type('#password', 'testtest12');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type=submit]')]);

// 1) الشات على نطاق المادة
await page.goto(base + '/chat' + (subject ? '?subject=' + subject : ''), { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 600));
const scope = await page.evaluate(() => {
  const el = [...document.querySelectorAll('.row__sub')].find((x) => x.textContent.includes('النطاق الحالي'));
  return el ? el.textContent.trim() : null;
});
await shot('chat-scope');

// 2) سؤال حقيقي (الموديل مش متاح محليًا، فالرد لازم يقول كده صريح)
await page.type('input[name=question]', 'البطين الأيسر ليه أقوى من الأيمن؟');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('form button[type=submit].btn--primary')]);
await new Promise((r) => setTimeout(r, 800));
const chatBody = await page.evaluate(() => document.body.innerText.slice(0, 1200));
await shot('chat-ask');

// 3) الخطة: توليد
await page.goto(base + '/plan', { waitUntil: 'networkidle2' });
const gen = await page.$('form button.btn--primary');
if (gen) { await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), gen.click()]); }
await new Promise((r) => setTimeout(r, 600));
const plan1 = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 900));
await shot('plan-generated');

// 4) إعادة توزيع الباقي
const resched = await page.$('form button.btn--ghost');
if (resched) { await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), resched.click()]); }
await new Promise((r) => setTimeout(r, 600));
const plan2 = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 900));
await shot('plan-rescheduled');

// 5) خطة إنقاذ
const rescue = await page.evaluateHandle(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'خطة إنقاذ'));
if (rescue) { await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), rescue.asElement().click()]); }
await new Promise((r) => setTimeout(r, 700));
const plan3 = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 900));
await shot('plan-rescue');

// 6) تعليم بند كخلص
const box = await page.$('form button.checkbox');
if (box) { await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), box.click()]); }
await new Promise((r) => setTimeout(r, 600));
const plan4 = await page.evaluate(() => {
  const done = [...document.querySelectorAll('.checkbox.is-done')].length;
  const cap = document.body.innerText.match(/\d+ من \d+/g) || [];
  return { done, cap };
});
await shot('plan-done');

console.log(JSON.stringify({ scope, chatBody, plan1, plan2, plan3, plan4, errs }, null, 2));
await browser.close();
