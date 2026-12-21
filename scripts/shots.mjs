// بوابة الفحص البصري: بيدخل بحساب حقيقي، بيقلب الثيم بضغطة، وبيصور كل شاشة
// في الأربع حالات، على 375 و1280، في الوضعين.
// بيتحقق من: التمرير الأفقي، أهداف اللمس، النص المقطوع، التباين،
// لون/خط الرابط الافتراضي بتاع المتصفح، وتوزيع المحتوى على عرض الشاشة.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';
const OUT = process.env.OUT || '/tmp/shots-p1';
const VIEWPORTS = (process.env.VIEWPORTS || '375,1280').split(',').map((v) => v.trim());
const ONLY = (process.env.ONLY || '').split(',').map((v) => v.trim()).filter(Boolean);
const KEEP = process.env.KEEP === '1';
if (!KEEP) fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const SCREENS = [
  { key: 'home', path: '/' },
  { key: 'library', path: '/library' },
  { key: 'plan', path: '/plan' },
  { key: 'settings', path: '/settings' },
];

// شاشات المرحلة 2 بتحتاج معرّفات حقيقية من scripts/seed-gate.mjs
try {
  const gate = JSON.parse(fs.readFileSync('/tmp/gate-state.json', 'utf8'));
  SCREENS.push(
    { key: 'subject', path: '/subjects/' + gate.subjectId },
    { key: 'upload', path: '/upload?subject=' + gate.subjectId },
    { key: 'source', path: '/sources/' + gate.extractedId },
    { key: 'source-ocr', path: '/sources/' + gate.ocrId },
    { key: 'source-failed', path: '/sources/' + gate.failedId },
  );
} catch {
  console.log('gate state missing — running the four tab screens only');
}
const STATES = ['filled', 'empty', 'loading', 'error'];
// شاشة المحاضرة بترندر 100 صفحة، فبنختبرها في الحالة المليانة بس (والفحوصات بتقرا محتواها)
const HEAVY = new Set(['source', 'source-ocr', 'source-failed']);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none'],
});

const report = { shots: [], problems: [], contrast: [], layout: [], clearance: [], bottom: [] };

// بوابة التتبع: لو الـworker والخطوط مش جوّه حزمة دالة الاستخراج، الاستخراج بيفشل
// على Vercel وإحنا محليًا مش بنحسّ بحاجة
let traceOk = false;
try {
  execFileSync('node', ['scripts/check-trace.mjs'], { stdio: 'pipe' });
  traceOk = true;
} catch (err) {
  const line = String(err.stderr || err.message).trim().split('\n')[0];
  report.problems.push('check-trace: ' + line);
}
if (traceOk) console.log('check-trace: ok');

async function newPage(width, height) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2 });
  return page;
}

async function signIn(page) {
  await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
  await page.type('#email', EMAIL);
  await page.type('#password', PASSWORD);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type="submit"]')]);
  return page.url();
}

async function setTheme(page, theme) {
  await page.goto(APP + '/settings', { waitUntil: 'networkidle2' });
  const label = theme === 'light' ? 'فاتح' : 'ليلي';
  const clicked = await page.evaluate((wanted) => {
    const buttons = Array.from(document.querySelectorAll('.segmented__item'));
    const target = buttons.find((b) => b.textContent.includes(wanted));
    if (!target) return false;
    target.click();
    return true;
  }, label);
  if (!clicked) throw new Error('theme button not found: ' + label);
  await page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {});
  return page.evaluate(() => document.documentElement.dataset.theme);
}

async function inspect(page) {
  return page.evaluate(() => {
    const UA_COLORS = ['rgb(0, 0, 238)', 'rgb(85, 26, 139)', 'rgb(0, 0, 255)'];
    const doc = document.scrollingElement;
    const hScroll = doc ? doc.scrollWidth - window.innerWidth : 0;

    const small = Array.from(document.querySelectorAll('.dock__item, .btn, .segmented__item, .iconbtn, .action, input, select'))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { cls: el.className || el.tagName, h: Math.round(r.height), w: Math.round(r.width) };
      })
      .filter((x) => x.h > 0 && x.h < 44)
      // الحقول المخفية عمدًا (input جوه مكوّن اختيار الملف) مش أهداف لمس
      .filter((x) => !String(x.cls).includes('visually-hidden'));

    const clipped = Array.from(document.querySelectorAll('.row__title, .h1, .display, .stat__n, .btn, .appbar__title'))
      .filter((el) => el.scrollWidth - el.clientWidth > 1)
      .map((el) => el.className + ' :: ' + el.textContent.trim().slice(0, 40));

    // أي عنصر لسه بلون الرابط الافتراضي بتاع المتصفح
    const uaColor = Array.from(document.querySelectorAll('body *'))
      .filter((el) => {
        if (!el.textContent.trim()) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return false;
        return UA_COLORS.includes(getComputedStyle(el).color);
      })
      .map((el) => (el.tagName + '.' + el.className + ' :: ' + el.textContent.trim().slice(0, 30)));

    // أي رابط متحطش عليه ستايل التصميم وطلع بخط تحت من المتصفح
    const uaUnderline = Array.from(document.querySelectorAll('a'))
      .filter((a) => {
        const style = getComputedStyle(a);
        if (!style.textDecorationLine.includes('underline')) return false;
        return !(a.classList.contains('link') || a.classList.contains('toast__action'));
      })
      .map((a) => a.className + ' :: ' + a.textContent.trim().slice(0, 30));

    const main = document.querySelector('.app__main');
    const dock = document.querySelector('.dock');
    const mainRect = main ? main.getBoundingClientRect() : null;
    const dockRect = dock ? dock.getBoundingClientRect() : null;
    const columns = Array.from(document.querySelectorAll('.desk-grid')).map(
      (grid) => new Set(Array.from(grid.children).map((child) => Math.round(child.getBoundingClientRect().left))).size,
    );
    const rects = [mainRect, dockRect].filter(Boolean);
    const used = rects.length
      ? Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))
      : 0;

    return {
      hScroll,
      small,
      clipped,
      uaColor,
      uaUnderline,
      layout: {
        mainRatio: mainRect ? Math.round((mainRect.width / window.innerWidth) * 1000) / 1000 : 0,
        usedRatio: Math.round((used / window.innerWidth) * 1000) / 1000,
        dockW: dockRect ? Math.round(dockRect.width) : 0,
        dockH: dockRect ? Math.round(dockRect.height) : 0,
        columns,
      },
    };
  });
}

const page = await newPage(375, 812);
const afterLogin = await signIn(page);
report.login = afterLogin;
if (!afterLogin.endsWith('/')) report.problems.push('login did not land on home: ' + afterLogin);

const ALL_VIEWPORTS = [
  { name: '375', width: 375, height: 812 },
  { name: '1280', width: 1280, height: 900 },
];
for (const viewport of ALL_VIEWPORTS.filter((v) => VIEWPORTS.includes(v.name))) {
  await page.setViewport({ width: viewport.width, height: viewport.height, deviceScaleFactor: 2 });
  for (const theme of ['light', 'dark']) {
    const applied = await setTheme(page, theme);
    if (applied !== theme) report.problems.push(`theme ${theme} did not apply (got ${applied})`);

    for (const screen of ONLY.length ? SCREENS.filter((sc) => ONLY.includes(sc.key)) : SCREENS) {
      for (const state of HEAVY.has(screen.key) ? ['filled'] : STATES) {
        const sep = screen.path.includes('?') ? '&' : '?';
        const url = APP + screen.path + (state === 'filled' ? '' : sep + 'state=' + state);
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
            break;
          } catch (err) {
            if (attempt === 2) throw err;
            await new Promise((r) => setTimeout(r, 400));
          }
        }
        await new Promise((r) => setTimeout(r, 250));
        const info = await inspect(page);
        const tag = `${viewport.name}/${theme}/${screen.key}/${state}`;
        if (info.hScroll > 0) report.problems.push(`${tag}: horizontal scroll ${info.hScroll}px`);
        if (info.small.length) report.problems.push(`${tag}: small targets ${JSON.stringify(info.small.slice(0, 3))}`);
        if (info.clipped.length) report.problems.push(`${tag}: clipped ${JSON.stringify(info.clipped.slice(0, 3))}`);
        if (info.uaColor.length) report.problems.push(`${tag}: default browser link colour ${JSON.stringify(info.uaColor.slice(0, 4))}`);
        if (info.uaUnderline.length) report.problems.push(`${tag}: default browser underline ${JSON.stringify(info.uaUnderline.slice(0, 4))}`);

        // عدّ عربي سليم: ممنوع رقم 3-10 قبل مفرد، وممنوع 0/1/2 قبل كلمة عادية
        const badCounts = await page.evaluate(() => {
          const forms = { 'مادة': 'singular', 'محاضرة': 'singular', 'صفحة': 'singular', 'مواد': 'plural', 'محاضرات': 'plural', 'صفحات': 'plural' };
          const out = [];
          const bad = (n, word) => {
            const tail = n % 100;
            const wantPlural = tail >= 3 && tail <= 10;
            const isPlural = forms[word] === 'plural';
            return n <= 2 || wantPlural !== isPlural;
          };
          const lines = document.body.innerText.split('\n').map((s) => s.trim()).filter(Boolean);
          // رقم وجمبه اسم في نفس السطر
          const inline = /(\d+)\s+(مادة|محاضرة|صفحة|مواد|محاضرات|صفحات)/g;
          for (const line of lines) {
            let m;
            while ((m = inline.exec(line))) {
              if (bad(Number(m[1]), m[2])) out.push(line.slice(0, 40));
            }
          }
          // رقم في سطر والاسم لوحده في السطر اللي بعده (خانات الإحصااءات)
          for (let i = 0; i < lines.length - 1; i++) {
            if (/^\d+$/.test(lines[i]) && forms[lines[i + 1]]) {
              if (bad(Number(lines[i]), lines[i + 1])) out.push(lines[i] + ' ' + lines[i + 1]);
            }
          }
          return [...new Set(out)].slice(0, 4);
        });
        if (badCounts.length) report.problems.push(`${tag}: wrong Arabic count ${JSON.stringify(badCounts)}`);

        // ممنوع كلام داخلي في الواجهة: أرقام مراحل، أسماء أدوات، مصطلحات بناء
        const leaks = await page.evaluate(() => {
          const text = document.body.innerText;
          return ['OCR', 'المرحلة', 'pdfjs', 'MVP', 'phase'].filter((w) => text.includes(w));
        });
        if (leaks.length) report.problems.push(`${tag}: internal wording ${JSON.stringify(leaks)}`);

        // أسماء التابات ثابتة، ومكتوبة بالياء (ي) مش بالألف المقصورة (ى)
        const navBad = await page.evaluate(() => {
          const wanted = ['الرئيسية', 'المكتبة', 'الخطة', 'الإعدادات'];
          return Array.from(document.querySelectorAll('.dock__item'))
            .map((el) => el.textContent.trim())
            .filter((text) => !wanted.includes(text) || text.includes('\u0649'));
        });
        if (navBad.length) report.problems.push(`${tag}: wrong nav label ${JSON.stringify(navBad)}`);

        // توزيع المحتوى: 1280 لازم يستخدم العرض، و375 لازم يبقى عمود واحد
        if (viewport.name === '1280') {
          if (info.layout.mainRatio < 0.7) report.problems.push(`${tag}: content uses only ${Math.round(info.layout.mainRatio * 100)}% of the width`);
          if (info.layout.usedRatio < 0.9) report.problems.push(`${tag}: layout uses only ${Math.round(info.layout.usedRatio * 100)}% of the width`);
          if (info.layout.dockW < 180) report.problems.push(`${tag}: dock is not a side rail (width ${info.layout.dockW})`);
          if (info.layout.dockH < 400) report.problems.push(`${tag}: dock is not a side rail (height ${info.layout.dockH})`);
          if (info.layout.columns.some((n) => n < 2)) report.problems.push(`${tag}: content is still one column at 1280 ${JSON.stringify(info.layout.columns)}`);
        } else {
          if (info.layout.dockH > 120) report.problems.push(`${tag}: dock is not a bottom bar (height ${info.layout.dockH})`);
          if (info.layout.dockW < 320) report.problems.push(`${tag}: dock too narrow (${info.layout.dockW})`);
          if (info.layout.columns.some((n) => n > 1)) report.problems.push(`${tag}: columns at 375 ${JSON.stringify(info.layout.columns)}`);
        }
        if (state === 'filled') report.layout.push({ tag, ...info.layout });

        // فحوصات المحتوى الجديدة للمرحلة 2
        if (state === 'filled' && screen.key === 'source') {
          const pageRows = await page.evaluate(() =>
            Array.from(document.querySelectorAll('.row__title'))
              .map((el) => el.textContent.trim())
              .filter((text) => /^صفحة \d+$/.test(text))
          );
          const last = pageRows[pageRows.length - 1] || '';
          if (pageRows.length !== 100) report.problems.push(`${tag}: ${pageRows.length} page rows instead of 100`);
          if (last !== 'صفحة 100') report.problems.push(`${tag}: last page row is "${last}" not صفحة 100`);
          if (!pageRows.every((text, i) => text === 'صفحة ' + (i + 1))) report.problems.push(`${tag}: page numbers do not run 1..100`);
        }
        if (state === 'filled' && screen.key === 'source-ocr') {
          const ocr = await page.evaluate(() => ({
            banner: document.body.innerText.includes('الصفحات دي صور'),
            emptyClaim: Array.from(document.querySelectorAll('.row__sub')).some((el) => el.textContent.trim() === ''),
          }));
          if (!ocr.banner) report.problems.push(`${tag}: scanned lecture is not flagged as needing OCR`);
          if (ocr.emptyClaim) report.problems.push(`${tag}: a page row is silently empty`);
        }
        if (state === 'filled' && screen.key === 'source-failed') {
          const failed = await page.evaluate(() => ({
            card: document.body.innerText.includes('الملف مش مقروء'),
            rows: Array.from(document.querySelectorAll('.row__title')).filter((el) => /^صفحة \d+$/.test(el.textContent.trim())).length,
          }));
          if (!failed.card) report.problems.push(`${tag}: corrupt file has no failure state`);
          if (failed.rows !== 0) report.problems.push(`${tag}: corrupt file still lists ${failed.rows} pages`);
        }

        // عند 375 آخر عنصر لازم يعدّي الدوك بـ16px على الأقل لما تنزل لآخر الصفحة
        if (viewport.name === '375') {
          const clearance = await page.evaluate(() => {
            window.scrollTo(0, document.documentElement.scrollHeight);
            const main = document.querySelector('.app__main');
            const dock = document.querySelector('.dock');
            if (!main || !dock) return null;
            let node = main;
            while (node.lastElementChild && node.lastElementChild.getBoundingClientRect().height > 0) {
              node = node.lastElementChild;
            }
            return Math.round(dock.getBoundingClientRect().top - node.getBoundingClientRect().bottom);
          });
          if (clearance === null) report.problems.push(`${tag}: could not measure the last element`);
          else if (clearance < 16) report.problems.push(`${tag}: last element clears the dock by only ${clearance}px`);
          else report.clearance.push({ tag, clearance });
          if (state === 'filled') {
            const bottomFile = path.join(OUT, `${viewport.name}-${theme}-${screen.key}-bottom.png`);
            await page.screenshot({ path: bottomFile });
            report.bottom.push(path.basename(bottomFile));
          }
          await page.evaluate(() => window.scrollTo(0, 0));
          await new Promise((r) => setTimeout(r, 120));
        }

        const file = path.join(OUT, `${viewport.name}-${theme}-${screen.key}-${state}.png`);
        await page.screenshot({ path: file });
        report.shots.push(path.basename(file));
      }
    }
  }
}

// فحص التباين: نسبة النص الأساسي على الخلفية في الوضعين
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1 });
for (const theme of ['light', 'dark']) {
  await setTheme(page, theme);
  await page.goto(APP + '/', { waitUntil: 'networkidle2' });
  const pairs = await page.evaluate(() => {
    function rgb(value) {
      const m = value.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const parts = m[1].split(',').map((n) => parseFloat(n.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] === undefined ? 1 : parts[3] };
    }
    function lum({ r, g, b }) {
      const f = (c) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    }
    function ratio(fg, bg) {
      const L1 = lum(fg);
      const L2 = lum(bg);
      return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    }
    function bgOf(el) {
      let node = el;
      while (node) {
        const style = getComputedStyle(node);
        const grad = style.backgroundImage && style.backgroundImage.match(/rgba?\([^)]+\)/);
        if (grad && style.backgroundImage !== 'none') {
          const fromGradient = rgb(grad[0]);
          if (fromGradient) return fromGradient;
        }
        const c = rgb(style.backgroundColor);
        if (c && c.a > 0.9) return c;
        node = node.parentElement;
      }
      return rgb(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    }
    const out = [];
    const samples = [
      ['display', document.querySelector('.display')],
      ['row title', document.querySelector('.row__title')],
      ['small', document.querySelector('.small')],
      ['caption', document.querySelector('.caption')],
      ['btn primary', document.querySelector('.btn--primary')],
      ['badge', document.querySelector('.badge')],
      ['dock active', document.querySelector('.dock__item.is-active')],
      ['link', document.querySelector('.link')],
    ];
    for (const [name, el] of samples) {
      if (!el) continue;
      const style = getComputedStyle(el);
      const fg = rgb(style.color);
      const bg = bgOf(el);
      if (!fg || !bg) continue;
      out.push({ name, ratio: Math.round(ratio(fg, bg) * 100) / 100 });
    }
    return out;
  });
  for (const pair of pairs) {
    if (pair.ratio < 4.5) report.problems.push(`contrast ${theme}/${pair.name}: ${pair.ratio}`);
  }
  report.contrast.push({ theme, pairs });
}

fs.writeFileSync(path.join(OUT, 'report-' + VIEWPORTS.join('-') + '-' + (ONLY.join('_') || 'all') + '.json'), JSON.stringify(report, null, 2));
console.log('shots:', report.shots.length);
console.log('problems:', report.problems.length);
for (const problem of report.problems.slice(0, 12)) console.log(' -', problem);
for (const row of report.layout) {
  console.log('layout', row.tag, 'main=' + Math.round(row.mainRatio * 100) + '%', 'used=' + Math.round(row.usedRatio * 100) + '%', 'dock=' + row.dockW + 'x' + row.dockH, 'cols=' + JSON.stringify(row.columns));
}
for (const row of report.clearance) console.log('clearance', row.tag, row.clearance + 'px');
for (const entry of report.contrast) {
  console.log(entry.theme, entry.pairs.map((p) => p.name + '=' + p.ratio).join(' '));
}

await browser.close();
