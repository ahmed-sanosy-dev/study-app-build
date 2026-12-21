// مسار الطالب الحقيقي في المتصفح من غير أي نداء موديل: بنعترض رد /api/generate ونحط مكانه
// نفس شكل الرد الحقيقي. مرة بأسئلة من غير ids (الغلطة الأصلية) ومرة بالأسئلة المخزنة بأرقامها.
//   node scripts/fresh-answer-shots.mjs      (بيحتاج السيرفر شغال على 3100)
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const SOURCE = process.env.SOURCE || '0944b46a-4a47-4b2f-b1c0-2cb3d9fe6fad';
const OUT = '/downloads/phase7-fresh';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('p7fresh:', ...a);
const tap = (h) => h.evaluate((el) => el.click());

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 1000, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', 'ahmed@example.com');
await page.type('#password', 'study-app-2026');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type="submit"]')]);

const stored = await page.evaluate(async (sourceId) => {
  const res = await fetch('/api/generate?sourceId=' + encodeURIComponent(sourceId) + '&level=standard', { cache: 'no-store' });
  const data = await res.json();
  return data?.stored || null;
}, SOURCE);
if (!stored?.questions?.length) throw new Error('مفيش كويز مخزن للمحاضرة');
log('stored questions:', stored.questions.length, 'ids?', stored.questions.every((q) => q.id !== undefined && q.id !== null));

const stripIds = (questions) => questions.map((q) => {
  const { id, ...rest } = q;
  return rest;
});
const payloadFor = (questions) => ({
  ok: true,
  reused: false,
  level: 'standard',
  model: 'mock',
  summary: stored.summary || 'ملخص',
  explanation: stored.explanation || 'شرح',
  questions,
});

let mode = 'no-ids';
await page.setRequestInterception(true);
page.on('request', async (req) => {
  const url = req.url();
  if (!url.includes('/api/generate')) return req.continue();
  if (req.method() === 'GET') {
    // بنخلي اللوحة تشوف «مفيش مخزن» عشان تمشي في مسار التوليد (POST)
    if (url.includes('level=')) return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, stored: null }) });
    return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, levels: [{ level: 'standard' }] }) });
  }
  const questions = mode === 'no-ids' ? stripIds(stored.questions) : stored.questions;
  return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(payloadFor(questions)) });
});

async function answerAll() {
  const cards = await page.$$('[data-testid="quiz-question"]');
  for (let i = 0; i < cards.length; i += 1) {
    const q = stored.questions[i];
    const card = cards[i];
    if (q.type === 'mcq') {
      const idx = q.choices.findIndex((c) => String(c).trim() === String(q.answer).trim());
      const buttons = await card.$$('[data-testid="quiz-choice"]');
      await tap(buttons[idx]);
    } else if (q.type === 'truefalse') {
      const buttons = await card.$$('[data-testid="quiz-tf"]');
      await tap(buttons[String(q.answer).trim() === 'صح' ? 0 : 1]);
    } else {
      await card.evaluate((el, text) => {
        const area = el.querySelector('[data-testid="quiz-short-input"]');
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(area, text);
        area.dispatchEvent(new Event('input', { bubbles: true }));
      }, 'إجابتي');
    }
  }
  return cards.length;
}

async function openFresh() {
  await page.goto(APP + '/sources/' + SOURCE, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid="quiz-panel"]');
  await page.click('[data-testid="quiz-level-standard"]');
  const first = await page.waitForSelector('[data-testid="quiz-generate"], [data-testid="quiz-question"]', { timeout: 30000 });
  const tag = await first.evaluate((el) => el.getAttribute('data-testid'));
  if (tag === 'quiz-generate') await page.click('[data-testid="quiz-generate"]');
  await page.waitForSelector('[data-testid="quiz-question"]', { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 800));
}

const readAttempt = () => page.evaluate(async (sourceId) => {
  const res = await fetch('/api/quiz/attempt?sourceId=' + encodeURIComponent(sourceId) + '&level=standard', { cache: 'no-store' });
  const data = await res.json();
  return data?.attempt || null;
}, SOURCE);

// ---------- ١) الرد من غير ids: الحفظ لازم يرفض بصوت عالي ----------
await page.goto(APP + '/sources/' + SOURCE, { waitUntil: 'networkidle2' });
const baseline = await readAttempt();
log('baseline attempt:', baseline ? baseline.score + '٪ / ' + baseline.answers.length + ' إجابة' : 'مفيش');
await openFresh();
const idsShown = await page.$$eval('[data-testid="quiz-question"]', (els) => els.length);
log('no-ids run: cards', idsShown);
await answerAll();
await page.$eval('[data-testid="quiz-grade"]', (el) => el.click());
await new Promise((r) => setTimeout(r, 2500));
const errText = await page.$eval('[data-testid="quiz-runner"]', (el) => el.textContent.replace(/\s+/g, ' ')).catch(() => '');
const errorShown = /مش قادرين نحفظ النتيجة/.test(errText);
const noteText = await page.$eval('[data-testid="quiz-score-note"]', (el) => el.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
log('no-ids run: note', noteText);
if (!/مش متخزنة/.test(noteText)) throw new Error('الملاحظة تحت النتيجة مش بتقول إنها مش متخزنة: ' + noteText);
log('no-ids run: error shown?', errorShown);
const attemptAfterFail = await readAttempt();
const changed = JSON.stringify(attemptAfterFail) !== JSON.stringify(baseline);
log('no-ids run: المحاولة اتغيرت؟', changed ? 'YES' : 'لا (زي ما هي)');
await page.screenshot({ path: OUT + '/1-no-ids-rejected.png', fullPage: false });
if (!errorShown) throw new Error('الحفظ من غير ids مرفضش بصوت عالي');
if (changed) throw new Error('اتكتبت محاولة من إجابات مش مربوطة');

// ---------- ٢) الرد بأرقام المخزن: نفس المسار بينجح ----------
mode = 'with-ids';
await openFresh();
await answerAll();
await page.$eval('[data-testid="quiz-grade"]', (el) => el.click());
await page.waitForSelector('[data-testid="quiz-score"]', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 1200));
const score = await page.$eval('[data-testid="quiz-score"]', (el) => el.textContent.trim());
log('with-ids run: score', score);
const saved = await page.evaluate(async (sourceId) => {
  const res = await fetch('/api/quiz/attempt?sourceId=' + encodeURIComponent(sourceId) + '&level=standard', { cache: 'no-store' });
  const data = await res.json();
  return data?.attempt || null;
}, SOURCE);
log('with-ids run: attempt score', saved?.score, 'answers', saved?.answers?.length, 'empty answers', (saved?.answers || []).filter((a) => !String(a.answer || '').trim()).length);
await page.screenshot({ path: OUT + '/2-with-ids-graded.png', fullPage: false });
if (!saved) throw new Error('مفيش محاولة متخزنة بعد الحفظ الصح');
if (!/^\d+ من \d+ صح — [1-9]/.test(score)) throw new Error('النتيجة مش حقيقية: ' + score);
if ((saved.answers || []).some((a) => !String(a.answer || '').trim())) throw new Error('فيه إجابة متخزنة فاضية');

await browser.close();
log('done');
