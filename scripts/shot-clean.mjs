// لقطات نظيفة للشاشات الستة: مكتبة، محاضرة، شات المكتبة، الخطة، تقرير التقدم، الإعدادات.
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:3100';
const out = process.env.OUT || '/downloads';
const email = process.env.EMAIL;
const subject = process.env.SUBJECT || '';
const source = process.env.SOURCE || '';
// مصدر من غير كروت: بنقراه من ملف البذرة بدل ما نعدّل الـworkflow.
let emptySource = process.env.EMPTY_SOURCE || '';
let examId = process.env.EXAM_ID || '';
if (!emptySource) {
  try {
    const seed = JSON.parse(readFileSync(process.env.SEED_JSON || '/tmp/seed.json', 'utf8'));
    emptySource = seed.emptySourceId || '';
    examId = seed.examId || '';
  } catch {}
}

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
  // رقم الرن في اسم الملف: كل صورة تتربط بالرن اللي طلعت منه من غير ما تعتمد على الوصف.
  const stamp = process.env.GITHUB_RUN_ID ? '-r' + process.env.GITHUB_RUN_ID : '';
  await page.screenshot({ path: `${out}/${name}${stamp}.png`, fullPage: full });
};

await page.goto(base + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.type('#email', email);
await page.type('#password', 'testtest12');
await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }), page.click('button[type=submit]')]);

// فحص التكرار: لو صورتين طلعوا نفس المحتوى، اللقطات مش دليل على حاجتين — نفشل بدل ما نسلّم.
async function assertUniqueShots() {
  const fs = await import('node:fs');
  const crypto = await import('node:crypto');
  const files = fs.readdirSync(out).filter((f) => f.endsWith('.png'));
  const seen = new Map();
  for (const f of files) {
    const h = crypto.createHash('md5').update(fs.readFileSync(`${out}/${f}`)).digest('hex');
    if (seen.has(h)) throw new Error(`صورتين بنفس المحتوى: ${seen.get(h)} = ${f}`);
    seen.set(h, f);
  }
}
const shots = [];
const go = async (path, name, full = false) => {
  const res = await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const status = res ? res.status() : 0;
  let styled = false;
  try {
    await page.waitForFunction(() => {
      const c = document.querySelector('.card');
      if (!c) return false;
      const r = getComputedStyle(c).borderRadius;
      return r && r !== '0px' && r !== '';
    }, { timeout: 25000 });
    styled = true;
  } catch {
    styled = false;
  }
  await new Promise((r) => setTimeout(r, waitMs));
  await shot(name, full);
  const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160));
  shots.push({ name, path, status, styled, text });
};

const waitMs = Number(process.env.WAIT || 1200);
const only = (process.env.SHOTS || 'library,lecture,chat,plan,progress,settings').split(',');
if (source && !only.includes('flashcards')) only.push('flashcards'); // جلسة الكروت بتتصور مع أي مصدر
if (only.includes('library')) await go('/library', 'clean-library');
if (only.includes('lecture') && source) await go('/sources/' + source, 'clean-lecture');
if (only.includes('chat')) await go('/chat' + (subject ? '?subject=' + subject : ''), 'clean-chat');
if (only.includes('plan')) await go('/plan', 'clean-plan');
if (only.includes('progress')) await go('/progress', 'clean-progress');
if (only.includes('settings')) await go('/settings', 'clean-settings');


// جلسة الفلاش كاردز: وش → قلب → «عرفت» → الكارت اللي بعده، مع تأكيد العدّاد.
if (only.includes('flashcards') && source) {
  const res = await page.goto(base + '/sources/' + source, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const status = res ? res.status() : 0;
  const session = { status, front: '', label: '', counter: '', afterFlip: '', afterKnown: '', counterNext: '', sameCard: false };
  try {
    await page.waitForSelector('.flashcard', { timeout: 30000 });
    await page.evaluate(() => document.querySelector('.flashcard').scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 800));
    session.front = await page.$eval('.flashcard__text', (n) => n.textContent.trim());
    session.label = await page.$eval('.flashcard__label', (n) => n.textContent.trim());
    session.counter = await page.evaluate(() => {
      const head = document.querySelector('.flashcard')?.closest('.card')?.querySelector('.card__head .caption');
      return head ? head.textContent.trim() : '';
    });
    await shot('flash-1-front');
    await page.click('.flashcard');
    await new Promise((r) => setTimeout(r, 500));
    session.afterFlip = await page.$eval('.flashcard__text', (n) => n.textContent.trim());
    await shot('flash-2-back');
    const btns = await page.$$('button');
    for (const b of btns) {
      const t = await page.evaluate((el) => el.textContent.trim(), b);
      if (t === 'عرفت') { await b.click(); break; }
    }
    await new Promise((r) => setTimeout(r, 600));
    const nextFront = await page.$eval('.flashcard__text', (n) => n.textContent.trim()).catch(() => '');
    session.afterKnown = nextFront;
    session.sameCard = nextFront === session.front;
    session.counterNext = await page.evaluate(() => {
      const head = document.querySelector('.flashcard')?.closest('.card')?.querySelector('.card__head .caption');
      return head ? head.textContent.trim() : '';
    });
    await shot('flash-3-next');
  } catch (e) {
    session.error = String(e.message).slice(0, 160);
  }
  shots.push({ name: 'flashcards', path: '/sources/' + source, ...session });
}


// حالة «مفيش كروت ومفيش مفتاح»: سطر واحد + زرار بيروح الإعدادات.
if (only.includes('flashcards') && emptySource) {
  const res = await page.goto(base + '/sources/' + emptySource, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const status = res ? res.status() : 0;
  const empty = { status, message: '', settingsHref: '' };
  try {
    await page.waitForFunction(
      () => [...document.querySelectorAll('.card h2')].some((h) => h.textContent.trim() === 'فلاش كاردز'),
      { timeout: 30000 },
    );
    await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'فلاش كاردز');
      h?.closest('.card')?.scrollIntoView({ block: 'center' });
    });
    await new Promise((r) => setTimeout(r, 700));
    empty.message = await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'فلاش كاردز');
      return h?.closest('.card')?.innerText.replace(/\s+/g, ' ').trim() || '';
    });
    empty.settingsHref = await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'فلاش كاردز');
      const a = h?.closest('.card')?.querySelector('a[href^="/settings"]');
      return a ? a.getAttribute('href') : '';
    });
    await shot('flash-4-nokey');
    // الزرار لازم يوصل للإعدادات ويفوكس على خانة المفتاح.
    if (empty.settingsHref) {
      await page.goto(base + empty.settingsHref, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForSelector('#model-key', { timeout: 30000 });
      await new Promise((r) => setTimeout(r, 900));
      empty.focusId = await page.evaluate(() => document.activeElement && document.activeElement.id);
      empty.keyVisible = await page.evaluate(() => {
        const n = document.querySelector('#model-key');
        if (!n) return false;
        const r = n.getBoundingClientRect();
        return r.top >= -4 && r.bottom <= window.innerHeight + 4;
      });
      await shot('flash-6-settings-focus');
    }
  } catch (e) {
    empty.error = String(e.message).slice(0, 160);
  }
  shots.push({ name: 'flashcards-empty', path: '/sources/' + emptySource, ...empty });
}

// تقرير الاكتمال في /progress.
if (only.includes('progress') || only.includes('flashcards')) {
  const res = await page.goto(base + '/progress', { waitUntil: 'domcontentloaded', timeout: 90000 });
  const report = { status: res ? res.status() : 0 };
  try {
    await page.waitForSelector('[data-testid="completion-report"]', { timeout: 30000 });
    report.percent = await page.$eval('[data-testid="completion-percent"]', (n) => n.textContent.trim());
    report.text = await page.$eval('[data-testid="completion-report"]', (n) => n.innerText.replace(/\s+/g, ' ').slice(0, 220));
    await page.evaluate(() => document.querySelector('[data-testid="completion-report"]')?.scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 600));
    await shot('completion-1');
  } catch (e) {
    report.error = String(e.message).slice(0, 160);
  }
  shots.push({ name: 'completion', path: '/progress', ...report });
}

// محاكاة امتحان كامل: بداية → سؤال ورا سؤال → تسليم → نتيجة ومراجعة.
if (only.includes('flashcards') && examId) {
  const sim = { examId, steps: [], score: '', answered: '', error: '' };
  try {
    const list = await page.goto(base + '/exams', { waitUntil: 'domcontentloaded', timeout: 90000 });
    sim.listStatus = list ? list.status() : 0;
    await page.waitForSelector('a[href$="/simulate"]', { timeout: 30000 });
    await page.click('a[href$="/simulate"]');
    await page.waitForSelector('[data-testid="exam-intro"]', { timeout: 30000 });
    await shot('exam-1-intro');
    await page.click('[data-testid="exam-start"]');
    await page.waitForSelector('[data-testid="exam-running"]', { timeout: 30000 });
    sim.steps.push(await page.evaluate(() => document.querySelector('.card__head h2')?.textContent.trim()));
    await shot('exam-2-question');

    for (let i = 0; i < 10; i += 1) {
      const answered = await page.evaluate(() => {
        const card = document.querySelector('[data-testid="exam-running"]');
        if (!card) return 'no-card';
        const skip = ['اللي قبله', 'اللي بعده', 'سلّم الامتحان'];
        const buttons = [...card.querySelectorAll('button')].filter((b) => !skip.includes(b.textContent.trim()));
        if (buttons.length) { buttons[0].click(); return 'picked'; }
        const area = card.querySelector('textarea');
        if (area) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
          setter.call(area, 'بيضخ الدم للدورة الكبيرة');
          area.dispatchEvent(new Event('input', { bubbles: true }));
          return 'typed';
        }
        return 'none';
      });
      sim.steps.push('q' + (i + 1) + ':' + answered);
      const next = await page.$('[data-testid="exam-next"]');
      if (next) {
        await next.click();
        await new Promise((r) => setTimeout(r, 350));
      } else {
        break;
      }
    }
    await page.click('[data-testid="exam-submit"]');
    await page.waitForSelector('[data-testid="exam-result"]', { timeout: 60000 });
    sim.score = await page.$eval('[data-testid="exam-score"]', (n) => n.textContent.trim());
    sim.answered = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="exam-result"]');
      return card ? card.innerText.replace(/\s+/g, ' ').slice(0, 200) : '';
    });
    await shot('exam-3-result', true);
  } catch (e) {
    sim.error = String(e.message).slice(0, 200);
  }
  shots.push({ name: 'exam-sim', ...sim });
}

// إعادة التوليد بمستوى تاني: الزرار جوه كارت الكويز وبيبدّل المستوى فعلًا.
if (only.includes('flashcards') && source) {
  const regen = {};
  try {
    await page.goto(base + '/sources/' + source, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForSelector('[data-testid="quiz-regenerate"]', { timeout: 30000 });
    regen.label = await page.$eval('[data-testid="quiz-regenerate"]', (n) => n.textContent.trim());
    regen.levelBefore = await page.evaluate(() => {
      const on = [...document.querySelectorAll('[data-testid^="quiz-level-"]')].find((b) => b.className.includes('btn--primary'));
      return on ? on.textContent.trim() : '';
    });
    await page.evaluate(() => document.querySelector('[data-testid="quiz-regenerate"]')?.scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 400));
    await shot('regen-1-button');
    await page.click('[data-testid="quiz-regenerate"]');
    await new Promise((r) => setTimeout(r, 2500));
    regen.levelAfter = await page.evaluate(() => {
      const on = [...document.querySelectorAll('[data-testid^="quiz-level-"]')].find((b) => b.className.includes('btn--primary'));
      return on ? on.textContent.trim() : '';
    });
    regen.cardText = await page.evaluate(() => document.querySelector('[data-testid="quiz-panel"]')?.innerText.replace(/\s+/g, ' ').slice(0, 180) || '');
    await shot('regen-2-switched');
  } catch (e) {
    regen.error = String(e.message).slice(0, 160);
  }
  shots.push({ name: 'quiz-regenerate', path: '/sources/' + source, ...regen });
}

// الخريطة الذهنية: الجذر والفروع والنقط، من غير أي مفتاح.
if (only.includes('flashcards') && source) {
  const map = {};
  try {
    await page.goto(base + '/sources/' + source, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForSelector('[data-testid="mindmap-root"]', { timeout: 30000 });
    map.root = await page.$eval('[data-testid="mindmap-root"]', (n) => n.textContent.trim());
    map.branches = await page.evaluate(() => document.querySelectorAll('.mindmap__branch').length);
    map.leaves = await page.evaluate(() => document.querySelectorAll('.mindmap__leaves li').length);
    await page.evaluate(() => document.querySelector('[data-testid="mindmap-panel"]')?.scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 600));
    await shot('mindmap-1');
  } catch (e) {
    map.error = String(e.message).slice(0, 160);
  }
  shots.push({ name: 'mindmap', path: '/sources/' + source, ...map });
}

// صفحة المحاضرة كاملة: عشان تبان أزرارها كلها مع بعض وهرمية الوزن البصري.
if (only.includes('flashcards') && source) {
  await page.goto(base + '/sources/' + source, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 1200));
  const weights = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.desk-col--main button.btn').forEach((b) => {
      const st = getComputedStyle(b);
      out.push({ label: b.textContent.trim().slice(0, 40), bg: st.backgroundColor });
    });
    return out;
  });
  // لقطات viewport (مش fullPage) عشان الشريط السفلي الـfixed ميترسمش في نص الصورة.
  // تصدير Google Doc من صفحة المحاضرة.
  await page.goto(base + '/sources/' + source, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="drive-export"]', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('[data-testid="drive-export"]')?.scrollIntoView({ block: 'center' }));
  await new Promise((r) => setTimeout(r, 400));
  await shot('export-1-button');
  await page.click('[data-testid="drive-export"] button');
  await page.waitForSelector('[data-testid="drive-export-result"]', { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 400));
  await shot('export-2-done');
  // لينك «افتح المستند» لازم يفتح حاجة فعلًا، مش نص على الشاشة.
  const openLink = await page.$('[data-testid="drive-export-result"] a');
  if (!openLink) throw new Error('no open-document link after export');
  await openLink.click();
  await page.waitForSelector('[data-testid="exported-doc"]', { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 400));
  await shot('export-3-opened');

  // فولدرات درايف: القايمة، ملفات فولدر، والاستيراد نفسه.
  await page.goto(base + '/drive', { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="drive-folders"]', { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 400));
  await shot('drive-1-folders');
  const firstFolder = await page.$('[data-testid="drive-folders"] a.list__main');
  if (!firstFolder) throw new Error('drive folders empty');
  await firstFolder.click();
  await page.waitForSelector('[data-testid="drive-files"]', { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 400));
  await shot('drive-2-files');
  // الفولدر ممكن يكون اتستورد قبل كده: الزرار بيختفي وبيتحول لسطر.
  const importBtn = await page.$('[data-testid="drive-import"] button');
  if (importBtn) {
    await importBtn.click();
    await page.waitForSelector('[data-testid="drive-import-result"]', { timeout: 90000 });
  } else {
    const done = await page.evaluate(() => document.querySelector('[data-testid="drive-import"]')?.innerText || '');
    if (!/اتستورد/.test(done)) throw new Error('import button missing and no imported line');
  }
  await new Promise((r) => setTimeout(r, 400));
  await shot('drive-3-imported');
  // تكملة الناقص: بعد الاستيراد، الفولدر بيقول إيه اللي ناقص وبيصلحه.
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="drive-files"]', { timeout: 20000 });
  if (await page.$('[data-testid="drive-gaps"]')) {
    await page.evaluate(() => document.querySelector('[data-testid="drive-gaps"]')?.scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 400));
    await shot('drive-4-gaps');
    await page.click('[data-testid="drive-fill"] button');
    await page.waitForSelector('[data-testid="drive-fill-result"]', { timeout: 90000 });
    await new Promise((r) => setTimeout(r, 400));
    await shot('drive-5-filled');
  }

  // تنفيذ بلا سؤال: أمر واحد بينفّذ على طول من غير تأكيد.
  await page.goto(base + '/', { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="command-bar"]', { timeout: 20000 });
  await page.type('[data-testid="command-input"]', 'راجع النهاردة');
  await new Promise((r) => setTimeout(r, 300));
  await shot('command-1-bar');
  await page.click('[data-testid="command-run"]');
  // التنفيذ نفسه: لازم يودّي على صفحة المراجعة من غير أي تأكيد.
  await page.waitForFunction(() => location.pathname === '/review', { timeout: 20000 });
  await page.goto(base + '/', { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="command-input"]', { timeout: 20000 });
  await page.type('[data-testid="command-input"]', 'كويز');
  await page.click('[data-testid="command-run"]');
  await page.waitForSelector('[data-testid="command-result"]', { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 500));
  await shot('command-2-needs-name');

  // توصيات النهاردة: من الرئيسية، ولازم القسم يبقى موجود وفيه سطر قبل اللقطة.
  await page.goto(base + '/', { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="recs"] .row__title', { timeout: 20000 });
  const recCount = await page.evaluate(() => document.querySelectorAll('[data-testid="recs"] .row').length);
  if (!recCount) throw new Error('recs section empty');
  await page.evaluate(() => document.querySelector('[data-testid="recs"]')?.scrollIntoView({ block: 'center' }));
  await new Promise((r) => setTimeout(r, 500));
  await shot('recs-1');

  // المراجعة المتباعدة: كارت، إجابة، وشاشة الخلاص.
  await page.goto(base + '/review', { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="review-card"]', { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 400));
  await shot('review-1');
  const buttons = await page.$$('[data-testid="review-card"] button.btn');
  if (buttons.length < 2) throw new Error('review buttons missing');
  for (let i = 0; i < 3; i++) {
    const btns = await page.$$('[data-testid="review-card"] button.btn');
    if (!btns.length) break;
    await btns[0].click();
    await new Promise((r) => setTimeout(r, 900));
  }
  await page.waitForSelector('[data-testid="review-done"]', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 400));
  await shot('review-2-done');

  // مراجعة قبل الامتحان: من رابط المحاكاة.
  if (examId) {
    await page.goto(base + '/exams/' + examId + '/review', { waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-testid="exam-review-weak"]', { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 400));
    await shot('exam-review-1');
  }

  // رجوع لصفحة المحاضرة قبل لقطات الهب والخريطة.
  await page.goto(base + '/sources/' + source, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('[data-testid="generate-hub"]', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 800));
  await page.evaluate(() => document.querySelector('[data-testid="generate-hub"]')?.scrollIntoView({ block: 'center' }));
  await new Promise((r) => setTimeout(r, 500));
  await shot('hub-1');
  await page.evaluate(() => document.querySelector('[data-testid="quiz-panel"]')?.scrollIntoView({ block: 'start' }));
  await new Promise((r) => setTimeout(r, 500));
  await shot('lecture-view-1');
  // آخر الصفحة: عشان يبان إن الشريط السفلي مش مغطّي آخر كارت.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise((r) => setTimeout(r, 600));
  await shot('lecture-bottom');
  shots.push({ name: 'lecture-buttons', path: '/sources/' + source, weights });
}

// نسخ ومشاركة النص: الزرار بينسخ فعلًا والحالة بتظهر.
if (only.includes('flashcards') && source) {
  const res = await page.goto(base + '/sources/' + source, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const share = { status: res ? res.status() : 0, note: '', clipboard: '' };
  try {
    await page.waitForSelector('[data-testid="copy-text"]', { timeout: 30000 });
    await page.evaluate(() => {
      try {
        window.__copied = '';
        navigator.clipboard.writeText = async (v) => { window.__copied = String(v); };
      } catch {}
    });
    await page.evaluate(() => document.querySelector('[data-testid="copy-text"]').scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 400));
    await page.click('[data-testid="copy-text"]');
    await page.waitForSelector('[data-testid="share-note"]', { timeout: 10000 });
    share.note = await page.$eval('[data-testid="share-note"]', (n) => n.textContent.trim());
    share.clipboard = await page.evaluate(() => String(window.__copied || '').slice(0, 80));
    share.length = await page.evaluate(() => String(window.__copied || '').length);
    await new Promise((r) => setTimeout(r, 400));
    await shot('share-1-copied');
  } catch (e) {
    share.error = String(e.message).slice(0, 160);
  }
  shots.push({ name: 'share-text', path: '/sources/' + source, ...share });
}

// الأسئلة المقالية: السؤال ظاهر، والإجابة النموذجية بتتفتح بالزرار.
if (only.includes('flashcards') && source) {
  const res = await page.goto(base + '/sources/' + source, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const essay = { status: res ? res.status() : 0, questions: 0, first: '', revealed: '' };
  try {
    await page.waitForFunction(
      () => [...document.querySelectorAll('.card h2')].some((h) => h.textContent.trim() === 'أسئلة مقالية'),
      { timeout: 30000 },
    );
    essay.questions = await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'أسئلة مقالية');
      return h?.closest('.card')?.querySelectorAll('[data-testid^="essay-"]:not([data-testid*="answer"])').length || 0;
    });
    essay.first = await page.evaluate(() => {
      const n = document.querySelector('[data-testid="essay-0"] .row__title');
      return n ? n.textContent.replace(/\s+/g, ' ').trim() : '';
    });
    await page.evaluate(() => document.querySelector('[data-testid="essay-0"]')?.scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 500));
    await shot('essay-1-closed');
    for (const b of await page.$$('[data-testid="essay-0"] button')) {
      const t = await page.evaluate((el) => el.textContent.trim(), b);
      if (t === 'اعرض الإجابة النموذجية') { await b.click(); break; }
    }
    await page.waitForSelector('[data-testid="essay-answer-0"]', { timeout: 10000 });
    essay.revealed = await page.evaluate(() => {
      const n = document.querySelector('[data-testid="essay-answer-0"]');
      return n ? n.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    });
    await page.evaluate(() => document.querySelector('[data-testid="essay-0"]')?.scrollIntoView({ block: 'center' }));
    await new Promise((r) => setTimeout(r, 500));
    await shot('essay-2-open');
  } catch (e) {
    essay.error = String(e.message).slice(0, 160);
  }
  shots.push({ name: 'essay', path: '/sources/' + source, ...essay });
}

// مفتاح المستخدم من المتصفح: الهيدر بيوصل للسيرفر فعلًا، والسيرفر بيستخدمه.
// السيرفر هنا مفيهوش مفتاح env، فلو الهيدر اتنسي كان الرد 'no-key' مش فشل توليد.
if (only.includes('flashcards') && emptySource) {
  const res = await page.goto(base + '/sources/' + emptySource, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const header = { status: res ? res.status() : 0, methods: [], message: '', retryButton: false };
  page.on('request', (r) => {
    if (r.url().includes('/api/flashcards')) header.methods.push(r.method());
  });
  try {
    await page.evaluate(() => {
      localStorage.setItem('model_key', 'invalid-key-from-browser');
      localStorage.setItem('model_provider', 'gemini');
    });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(
      () => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'ولّد كروت مراجعة'),
      { timeout: 30000 },
    );
    for (const b of await page.$$('button')) {
      const t = await page.evaluate((el) => el.textContent.trim(), b);
      if (t === 'ولّد كروت مراجعة') { await b.click(); break; }
    }
    await page.waitForFunction(
      () => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'جرّب تاني'),
      { timeout: 60000 },
    );
    header.retryButton = true;
    header.message = await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'فلاش كاردز');
      return h?.closest('.card')?.innerText.replace(/\s+/g, ' ').trim() || '';
    });
    header.preflight = header.methods.includes('OPTIONS');
    await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'فلاش كاردز');
      h?.closest('.card')?.scrollIntoView({ block: 'center' });
    });
    await new Promise((r) => setTimeout(r, 500));
    await shot('flash-7-userkey-failed');
    await page.evaluate(() => { localStorage.removeItem('model_key'); localStorage.removeItem('model_provider'); });
  } catch (e) {
    header.error = String(e.message).slice(0, 180);
  }
  shots.push({ name: 'flashcards-user-key', path: '/sources/' + emptySource, ...header });
}

// الحالة التالتة: مفتاح موجود بس التوليد فشل (مفتاح غلط). بنشغّل سيرفر تاني
// بنفس البناء بمفتاح غلط، فالفشل جاي من المزوّد نفسه مش من محاكاة في المتصفح.
if (only.includes('flashcards') && emptySource && process.env.SKIP_FAIL !== '1') {
  const { spawn } = await import('node:child_process');
  const port = 3101;
  const failBase = 'http://localhost:' + port;
  const srv = spawn('npx', ['next', 'start', '-p', String(port)], {
    env: { ...process.env, GEMINI_API_KEY: 'invalid-key-ci-fail', GROQ_API_KEY: '' },
    stdio: 'ignore',
  });
  const failed = { path: '/sources/' + emptySource, server: failBase };
  try {
    const up = Date.now();
    while (Date.now() - up < 90000) {
      try {
        const r = await fetch(failBase + '/login');
        if (r.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 1000));
    }
    failed.upAfterSec = Math.round((Date.now() - up) / 1000);
    await page.goto(failBase + '/sources/' + emptySource, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(
      () => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'ولّد كروت مراجعة'),
      { timeout: 30000 },
    );
    for (const b of await page.$$('button')) {
      const t = await page.evaluate((el) => el.textContent.trim(), b);
      if (t === 'ولّد كروت مراجعة') { await b.click(); break; }
    }
    await page.waitForFunction(
      () => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'جرّب تاني'),
      { timeout: 60000 },
    );
    failed.retryButton = true;
    failed.message = await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'فلاش كاردز');
      return h?.closest('.card')?.innerText.replace(/\s+/g, ' ').trim() || '';
    });
    await page.evaluate(() => {
      const h = [...document.querySelectorAll('.card h2')].find((n) => n.textContent.trim() === 'فلاش كاردز');
      h?.closest('.card')?.scrollIntoView({ block: 'center' });
    });
    await new Promise((r) => setTimeout(r, 600));
    await shot('flash-5-failed');
  } catch (e) {
    failed.error = String(e.message).slice(0, 200);
  } finally {
    try { srv.kill('SIGTERM'); } catch {}
  }
  shots.push({ name: 'flashcards-failed', ...failed });
}

await assertUniqueShots();
console.log(JSON.stringify({ shots, errs }, null, 2));
await browser.close();
