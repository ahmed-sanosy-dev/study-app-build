// لقطات المرحلة ٧: بنجاوب الكويز، نشوف النتيجة، وندوس «افتح الصفحة» ونتأكد إن صفحة ٣ ظهرت.
//   node scripts/progress-shots.mjs      (بيحتاج السيرفر شغال على 3100)
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const SOURCE = process.env.SOURCE || '0944b46a-4a47-4b2f-b1c0-2cb3d9fe6fad';
const EMAIL = 'ahmed@example.com';
const PASSWORD = 'study-app-2026';
const OUT = '/downloads/phase7-shots';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const log = (...args) => console.log('p7:', ...args);
// الدوس من جوه الصفحة نفسها: أضمن من دوس الماوس على شاشة موبايل فيها شريط سفلي.
const tap = (handle) => handle.evaluate((el) => el.click());

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (msg) => { if (msg.type() === 'error') log('console error:', msg.text().slice(0, 200)); });

await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', EMAIL);
await page.type('#password', PASSWORD);
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type="submit"]')]);
log('login ->', page.url());

const stored = await page.evaluate(async (sourceId) => {
  const res = await fetch('/api/generate?sourceId=' + encodeURIComponent(sourceId) + '&level=standard', { cache: 'no-store' });
  const data = await res.json();
  return data?.stored?.questions || [];
}, SOURCE);
log('stored questions:', stored.length);
const page3Index = stored.findIndex((q) => Number(q.page_number) === 3);
log('first question on page 3:', page3Index, stored[page3Index]?.type);

async function openQuiz(restart = true) {
  await page.goto(APP + '/sources/' + SOURCE, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid="quiz-panel"]');
  await page.click('[data-testid="quiz-level-standard"]');
  const first = await page.waitForSelector('[data-testid="quiz-runner"], [data-testid="quiz-generate"]', { timeout: 60000 });
  const tag = await first.evaluate((el) => el.getAttribute('data-testid'));
  if (tag === 'quiz-generate') await page.click('[data-testid="quiz-generate"]');
  await page.waitForSelector('[data-testid="quiz-question"]', { timeout: 90000 });
  await new Promise((r) => setTimeout(r, 1200));
  // لو في محاولة متخزنة، اللوحة بتفتح على النتيجة: «حل تاني» بترجّعنا لشاشة الإجابة.
  if (restart && !(await page.$('[data-testid="quiz-grade"]'))) {
    const restart = await page.$('[data-testid="quiz-restart"]');
    if (restart) {
      await restart.evaluate((el) => el.click());
      await page.waitForSelector('[data-testid="quiz-grade"]', { timeout: 20000 });
    }
  }
}
await openQuiz();

const cards = await page.$$('[data-testid="quiz-question"]');
log('question cards:', cards.length);
if (cards.length !== stored.length) throw new Error('عدد الأسئلة في الشاشة مش زي المخزّن');

// نجاوب كل سؤال صح، ما عدا أول سؤال في صفحة ٣: نجيبه غلط عشان الصفحة تطلع في قائمة المراجعة.
for (let i = 0; i < cards.length; i += 1) {
  const card = cards[i];
  const q = stored[i];
  const badge = await card.$eval('[data-testid="quiz-question-page"]', (el) => el.textContent.trim());
  const shownPage = Number((badge.match(/\d+/) || [])[0]);
  if (shownPage !== Number(q.page_number)) throw new Error('رقم الصفحة على السؤال ' + i + ' مش زي المخزّن');
  const wrongHere = i === page3Index;
  if (q.type === 'mcq') {
    const correctIndex = q.choices.findIndex((c) => String(c).trim() === String(q.answer).trim());
    if (correctIndex < 0) throw new Error('الإجابة الصح مش في الاختيارات، سؤال ' + i);
    const target = wrongHere ? (correctIndex + 1) % q.choices.length : correctIndex;
    const buttons = await card.$$('[data-testid="quiz-choice"]');
    await tap(buttons[target]);
  } else if (q.type === 'truefalse') {
    const order = ['صح', 'خطأ'];
    const correctIndex = order.indexOf(String(q.answer).trim());
    if (correctIndex < 0) throw new Error('إجابة صح/خطأ غريبة في سؤال ' + i);
    const target = wrongHere ? 1 - correctIndex : correctIndex;
    const buttons = await card.$$('[data-testid="quiz-tf"]');
    await tap(buttons[target]);
  } else {
    await card.evaluate((el, text) => {
      const area = el.querySelector('[data-testid="quiz-short-input"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(area, text);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }, 'إجابتي في سطر');
  }
}

const missingBefore = await page.$eval('[data-testid="quiz-missing"]', (el) => el.textContent.trim()).catch(() => 'مفيش ناقص');
log('before grading:', missingBefore);
await page.$eval('[data-testid="quiz-grade"]', (el) => el.click());
await page.waitForSelector('[data-testid="quiz-score"]', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 1200));

const score = await page.$eval('[data-testid="quiz-score"]', (el) => el.textContent.trim());
const concepts = await page.$$eval('[data-testid="quiz-concept-row"]', (rows) => rows.map((row) => row.textContent.replace(/\s+/g, ' ').trim()));
const weak = await page.$$eval('[data-testid="quiz-weak-page"]', (rows) => rows.map((row) => ({
  text: row.textContent.replace(/\s+/g, ' ').trim(),
  href: row.querySelector('a')?.getAttribute('href') || null,
})));
log('score:', score);
log('concept rows:', concepts.length, JSON.stringify(concepts.slice(0, 3)));
log('weak pages:', JSON.stringify(weak));

// الأسئلة القصيرة: بنعلّمها بإيدنا — كلها صح ما عدا سؤال صفحة ٣
const cards2 = await page.$$('[data-testid="quiz-question"]');
let marked = 0;
for (let i = 0; i < cards2.length; i += 1) {
  if (stored[i].type !== 'short') continue;
  const selector = i === page3Index ? '[data-testid="quiz-self-wrong"]' : '[data-testid="quiz-self-correct"]';
  const button = await cards2[i].$(selector);
  if (!button) continue;
  await tap(button);
  marked += 1;
  await new Promise((r) => setTimeout(r, 700));
}
log('self-marked short answers:', marked);
await new Promise((r) => setTimeout(r, 900));

await new Promise((r) => setTimeout(r, 1200));
const finalScore = await page.$eval('[data-testid="quiz-score"]', (el) => el.textContent.trim());
const finalSub = await page.$eval('[data-testid="quiz-summary-card"] .row__sub', (el) => el.textContent.trim());
const finalWeak = await page.$$eval('[data-testid="quiz-weak-page"]', (rows) => rows.map((row) => ({
  text: row.textContent.replace(/\s+/g, ' ').trim(),
  href: row.querySelector('a')?.getAttribute('href') || null,
})));
const finalConcepts = await page.$$eval('[data-testid="quiz-concept-row"]', (rows) => rows.map((row) => row.textContent.replace(/\s+/g, ' ').trim()));
log('final score:', finalScore, '|', finalSub);
log('final weak pages:', JSON.stringify(finalWeak));
log('final concept rows:', finalConcepts.length);
await page.screenshot({ path: OUT + '/1-result.png', fullPage: true });
// لقطة للنتيجة كاملة في شاشة واحدة: قائمة المفاهيم كلها ظاهرة (الشريط السفلي بيغطي جزء في اللقطة الطويلة)
await page.$eval('[data-testid="quiz-summary-card"]', (el) => el.scrollIntoView({ block: 'start' }));
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: OUT + '/4-concepts.png' });

if (!/95٪/.test(finalScore)) throw new Error('النتيجة النهائية مش ٩٥٪: ' + finalScore);
if (finalWeak.length !== 1 || !/صفحة 3/.test(finalWeak[0].text)) throw new Error('قائمة المراجعة مش صفحة ٣ بس: ' + JSON.stringify(finalWeak));
if (!/المرة اللي قبلها:/.test(finalSub)) throw new Error('النتيجة القديمة مش ظاهرة: ' + finalSub);
const page3 = finalWeak[0];
log('page-3 link:', page3.href);

await Promise.all([
  page.waitForNavigation({ waitUntil: 'networkidle2' }),
  page.evaluate(() => document.querySelector('[data-testid="quiz-weak-page"] a[href$="#page-3"]').click()),
]);
await new Promise((r) => setTimeout(r, 1200));
const landed = await page.evaluate(() => {
  const target = document.getElementById('page-3');
  if (!target) return { found: false };
  const rect = target.getBoundingClientRect();
  return {
    found: true,
    hash: location.hash,
    top: Math.round(rect.top),
    inView: rect.top >= -4 && rect.top < window.innerHeight - 100,
    text: target.textContent.replace(/\s+/g, ' ').trim().slice(0, 80),
    title: target.querySelector('.row__title')?.textContent.trim() || null,
  };
});
log('landed:', JSON.stringify(landed));
await page.screenshot({ path: OUT + '/2-page3.png' });
if (!landed.found || !landed.inView || landed.title !== 'صفحة 3') throw new Error('اللينك ماوصلش لصفحة ٣: ' + JSON.stringify(landed));

// محاولة تانية: نجيب سؤال صفحة ٣ صح ونتأكد إن المحاولة بتتحدّث في مكانها والنتيجة القديمة ظاهرة
await openQuiz(false);
await page.waitForSelector('[data-testid="quiz-score"]', { timeout: 15000 });
const reopened = await page.$eval('[data-testid="quiz-score"]', (el) => el.textContent.replace(/\s+/g, ' ').trim());
const reopenedSub = await page.$eval('[data-testid="quiz-summary-card"] .row__sub', (el) => el.textContent.replace(/\s+/g, ' ').trim());
const reopenedWeak = await page.$$eval('[data-testid="quiz-weak-page"]', (rows) => rows.map((row) => row.textContent.replace(/\s+/g, ' ').trim()));
log('reopened:', reopened, '|', reopenedSub, '|', JSON.stringify(reopenedWeak));
await page.screenshot({ path: OUT + '/3-reopen.png', fullPage: true });
if (!/95٪/.test(reopened)) throw new Error('المحاولة المتخزنة رجعت بغير نتيجتها: ' + reopened);
if (reopenedWeak.length !== 1) throw new Error('الصفحات المتخزنة مش صفحة واحدة: ' + JSON.stringify(reopenedWeak));

await browser.close();
log('done');
