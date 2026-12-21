// المرحلة ٧ على الجهاز: بنزرع كويز محلي في Dexie (من غير أي نداء موديل)، نجاوب، نعمل ريفريش،
// ونجرب اللينك من غير نت.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const OUT = '/downloads/phase7-local';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('p7local:', ...a);
const tap = (h) => h.evaluate((el) => el.click());

const SOURCE = 'src-p7-local';
const SUBJECT = 'sub-p7-local';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 1400, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', 'ahmed@example.com');
await page.type('#password', 'study-app-2026');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type="submit"]')]);
log('login ->', page.url());

// بنفتح /local الأول عشان Dexie يعمل المخطط، وبعدها بنكتب الصفوف
await page.goto(APP + '/local', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));

const now = new Date().toISOString();
const pages = [
  { sourceId: SOURCE, number: 1, text: 'الصفحة الأولى: الكيمياء العضوية تدرس مركبات الكربون. ' + 'حبر '.repeat(20) },
  { sourceId: SOURCE, number: 2, text: 'الصفحة الثانية: الألكانات هيدروكربونات مشبعة صيغتها العامة CnH2n+2. ' + 'حبر '.repeat(20) },
  { sourceId: SOURCE, number: 3, text: 'الصفحة الثالثة: التفاعلات العضوية أربعة أنواع: الإحلال، الإضافة، الحذف، وإعادة الترتيب. ' + 'حبر '.repeat(20) },
];
const questions = [
  { type: 'mcq', prompt: 'الكيمياء العضوية تدرس إيه؟', choices: ['مركبات الكربون', 'الفلزات', 'الغازات النبيلة', 'المعادن'], answer: 'مركبات الكربون', concept: 'تعريف الكيمياء العضوية', page_number: 1, explanation: 'النص بيقول كده.' },
  { type: 'mcq', prompt: 'الألكانات إيه؟', choices: ['غير مشبعة', 'مشبعة', 'أيونية', 'معقدة'], answer: 'مشبعة', concept: 'الألكانات', page_number: 2, explanation: 'مشبعة.' },
  { type: 'truefalse', prompt: 'صيغة الألكانات العامة CnH2n+2.', answer: 'صح', concept: 'الألكانات', page_number: 2, explanation: 'صح.' },
  { type: 'truefalse', prompt: 'مركبات الكربون مش موضوع الكيمياء العضوية.', answer: 'خطأ', concept: 'تعريف الكيمياء العضوية', page_number: 1, explanation: 'خطأ.' },
  { type: 'mcq', prompt: 'التفاعلات العضوية كام نوع؟', choices: ['نوعين', 'ثلاثة', 'أربعة', 'خمسة'], answer: 'أربعة', concept: 'أنواع التفاعلات', page_number: 3, explanation: 'أربعة أنواع.' },
  { type: 'short', prompt: 'اذكر نوعين من التفاعلات العضوية.', answer: 'الإحلال والإضافة', concept: 'أنواع التفاعلات', page_number: 3, explanation: 'الإحلال والإضافة من الأنواع.' },
];
const payload = { level: 'standard', summary: 'ملخص محلي قصير.', explanation: 'شرح محلي قصير.', questions };

async function storeNames() {
  return page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('thakir-local');
    open.onsuccess = () => {
      const db = open.result;
      const names = [...db.objectStoreNames];
      db.close();
      resolve(names);
    };
    open.onerror = () => resolve([]);
  }));
}

async function ensureSchema() {
  const need = ['subjects', 'sources', 'pages', 'artifacts', 'study_sessions', 'attempts', 'weak_points'];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const names = await storeNames();
    if (need.every((name) => names.includes(name))) return names;
    await page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.deleteDatabase('thakir-local');
      req.onsuccess = resolve;
      req.onerror = resolve;
      req.onblocked = resolve;
    }));
    // صفحة مادة محلية بتفتح Dexie فعليًا (وبتعمل المخطط) حتى لو المادة مش موجودة
    await page.goto(APP + '/local/subjects/seed-trigger', { waitUntil: 'networkidle2' });
    await new Promise((r) => setTimeout(r, 2500));
  }
  return storeNames();
}
log('stores:', JSON.stringify(await ensureSchema()));

const seeded = await page.evaluate(async (data) => {
  const open = indexedDB.open('thakir-local');
  const db = await new Promise((resolve, reject) => {
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(new Error('فتح القاعدة فشل'));
  });
  const names = ['subjects', 'sources', 'pages', 'artifacts'];
  const tx = db.transaction(names, 'readwrite');
  tx.objectStore('subjects').put({ id: data.SUBJECT, name: 'مادة محلية', mode: 'local', scope: 'private', createdAt: data.now });
  tx.objectStore('sources').put({ id: data.SOURCE, subjectId: data.SUBJECT, title: 'محاضرة محلية', status: 'ready', pageCount: data.pages.length, createdAt: data.now });
  for (const row of data.pages) tx.objectStore('pages').put(row);
  tx.objectStore('artifacts').put({ id: data.SOURCE + ':standard', sourceId: data.SOURCE, level: 'standard', payload: data.payload, createdAt: data.now });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('الكتابة فشلت'));
  });
  const stores = [...db.objectStoreNames];
  db.close();
  return stores;
}, { SOURCE, SUBJECT, now, pages, payload });
log('seeded stores:', JSON.stringify(seeded));

async function openLocal(restart = true) {
  await page.goto(APP + '/local/sources/' + SOURCE, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid="quiz-panel"]', { timeout: 30000 });
  await page.click('[data-testid="quiz-level-standard"]');
  await page.waitForSelector('[data-testid="quiz-question"]', { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1200));
  if (restart && !(await page.$('[data-testid="quiz-grade"]'))) {
    const restart = await page.$('[data-testid="quiz-restart"]');
    if (restart) {
      await tap(restart);
      await page.waitForSelector('[data-testid="quiz-grade"]', { timeout: 20000 });
    }
  }
}

await openLocal();
const cards = await page.$$('[data-testid="quiz-question"]');
log('cards:', cards.length);
if (cards.length !== questions.length) throw new Error('عدد الأسئلة مش زي المزروع');

const page3Index = questions.findIndex((q) => q.page_number === 3);
for (let i = 0; i < cards.length; i += 1) {
  const q = questions[i];
  const card = cards[i];
  if (q.type === 'mcq') {
    const correctIndex = q.choices.indexOf(q.answer);
    const target = i === page3Index ? (correctIndex + 1) % q.choices.length : correctIndex;
    const buttons = await card.$$('[data-testid="quiz-choice"]');
    await tap(buttons[target]);
  } else if (q.type === 'truefalse') {
    const order = ['صح', 'خطأ'];
    const buttons = await card.$$('[data-testid="quiz-tf"]');
    await tap(buttons[order.indexOf(q.answer)]);
  } else {
    await card.evaluate((el, text) => {
      const area = el.querySelector('[data-testid="quiz-short-input"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(area, text);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }, 'الإحلال والإضافة');
  }
}
const missing = await page.$eval('[data-testid="quiz-missing"]', (el) => el.textContent.trim()).catch(() => 'مفيش ناقص');
log('before grading:', missing);
await page.$eval('[data-testid="quiz-grade"]', (el) => el.click());
await page.waitForSelector('[data-testid="quiz-score"]', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 800));
// السؤال القصير: بنعلّمه صح بإيدنا
const selfBtn = await page.$('[data-testid="quiz-question"]:last-child [data-testid="quiz-self-correct"]');
const selfButtons = await page.$$('[data-testid="quiz-self-correct"]');
if (selfButtons.length) await tap(selfButtons[0]);
await new Promise((r) => setTimeout(r, 1200));

const score = await page.$eval('[data-testid="quiz-score"]', (el) => el.textContent.trim());
const sub = await page.$eval('[data-testid="quiz-summary-card"] .row__sub', (el) => el.textContent.trim());
const concepts = await page.$$eval('[data-testid="quiz-concept-row"]', (rows) => rows.map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
// الرد بتاع الحفظ التاني لازم يقول النتيجة القديمة على طول، مش بعد ريفريش
if (!/المرة اللي قبلها: 67٪/.test(sub)) {
  throw new Error('رد الحفظ التاني مش بيقول النتيجة القديمة: ' + sub);
}
log('second save response carries previous score: ok');
const weak = await page.$$eval('[data-testid="quiz-weak-page"]', (rows) => rows.map((r) => ({ text: r.textContent.replace(/\s+/g, ' ').trim(), href: r.querySelector('a')?.getAttribute('href') || null })));
log('score:', score, '|', sub);
log('concepts:', JSON.stringify(concepts));
log('weak:', JSON.stringify(weak));
await page.screenshot({ path: OUT + '/1-local-result.png', fullPage: false });

const stored = await page.evaluate(async (id) => {
  const open = indexedDB.open('thakir-local');
  const db = await new Promise((res, rej) => { open.onsuccess = () => res(open.result); open.onerror = () => rej(new Error('x')); });
  const read = (store, index, key) => new Promise((res, rej) => {
    const tx = db.transaction([store], 'readonly');
    const req = tx.objectStore(store).index(index).getAll(key);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  const out = {
    sessions: await read('study_sessions', 'sourceId', id),
    attempts: await read('attempts', 'sessionId', id + ':standard'),
    weak: await read('weak_points', 'sourceId', id),
  };
  db.close();
  return { sessions: out.sessions.length, score: out.sessions[0]?.score, prev: out.sessions[0]?.previousScore, attempts: out.attempts.length, weak: out.weak.map((r) => r.page) };
}, SOURCE);
log('dexie:', JSON.stringify(stored));
if (stored.sessions !== 1) throw new Error('مش محاولة واحدة في Dexie: ' + stored.sessions);
if (stored.attempts !== questions.length) throw new Error('صفوف الإجابات في Dexie: ' + stored.attempts);
if (JSON.stringify(stored.weak) !== '[3]') throw new Error('صفحات Dexie: ' + JSON.stringify(stored.weak));

// ريفريش: المحاولة لازم ترجع من الجهاز
await openLocal(false);
await page.waitForSelector('[data-testid="quiz-score"]', { timeout: 20000 });
const afterReload = await page.$eval('[data-testid="quiz-score"]', (el) => el.textContent.trim());
const afterSub = await page.$eval('[data-testid="quiz-summary-card"] .row__sub', (el) => el.textContent.trim());
const afterWeak = await page.$$eval('[data-testid="quiz-weak-page"]', (rows) => rows.map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
log('after reload:', afterReload, '|', afterSub, '|', JSON.stringify(afterWeak));
await page.screenshot({ path: OUT + '/2-local-after-reload.png', fullPage: false });

// من غير نت: نعيد تحميل الصفحة من الكاش ونشوف المحاولة واللينك
await page.setOfflineMode(true);
await page.reload({ waitUntil: 'domcontentloaded' }).catch((err) => log('offline reload error:', String(err).slice(0, 120)));
await new Promise((r) => setTimeout(r, 2500));
const offlineState = await page.evaluate(() => ({
  url: location.href,
  hasRunner: !!document.querySelector('[data-testid="quiz-runner"]'),
  hasScore: !!document.querySelector('[data-testid="quiz-score"]'),
  hasPanel: !!document.querySelector('[data-testid="quiz-panel"]'),
  body: document.body.innerText.slice(0, 120).replace(/\s+/g, ' '),
}));
log('offline state:', JSON.stringify(offlineState));
await page.screenshot({ path: OUT + '/3-local-offline.png', fullPage: false });

if (offlineState.hasScore) {
  const link = await page.$('[data-testid="quiz-weak-page"] a[href$="#page-3"]');
  if (!link) throw new Error('لينك صفحة ٣ مش موجود من غير نت');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded' }).catch(() => {}),
    page.evaluate(() => document.querySelector('[data-testid="quiz-weak-page"] a[href$="#page-3"]').click()),
  ]);
  await new Promise((r) => setTimeout(r, 2500));
  const landed = await page.evaluate(() => {
    const target = document.getElementById('page-3');
    if (!target) return { found: false, url: location.href };
    const rect = target.getBoundingClientRect();
    return { found: true, hash: location.hash, top: Math.round(rect.top), inView: rect.top >= -4 && rect.top < window.innerHeight - 100, text: target.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) };
  });
  log('offline landed:', JSON.stringify(landed));
  await page.screenshot({ path: OUT + '/4-local-offline-page3.png', fullPage: false });
  if (!landed.found || !landed.inView || !/الصفحة الثالثة/.test(landed.text || '')) throw new Error('اللينك من غير نت ماوصلش لصفحة ٣: ' + JSON.stringify(landed));
} else {
  log('offline reload did not restore the app shell; will report exactly that');
}

await browser.close();
log('done');
