// بوابة المرحلة 5: الوضع المحلي على البناء الحقيقي.
// كل فحص بيمشي من الشاشة اللي أحمد بيضغطها، وبيقارن اللي حصل باللي المفروض:
//  1) مادة محلية بتتعمل على الجهاز من غير أي صف على السيرفر
//  2) PDF نصي بيتقرا في المتصفح والنص بيتحفظ محلي
//  3) صفحة ممسوحة بتعدي على السيرفر كصورة مرة واحدة، والسيرفر مايخزّنش حاجة
//  4) تصدير نسخة ثم استيرادها على «جهاز تاني» بيرجّع المكتبة
//  5) تبديل مادة من محلي لسيرفر بيرفع مرة واحدة، والضغط تاني مايكرّرش
//  6) نفس المحاضرة الممسوحة من المسارين بتطلع نفس عدد صفحات النص
//
//   DATABASE_URL=... node scripts/check-local.mjs
//   APP=http://127.0.0.1:3100 node scripts/check-local.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import puppeteer from 'puppeteer-core';
import { extractPdf } from '../lib/pdf.js';
import { ocrPdfPage } from '../lib/ocr.js';
import { MIN_CHARS_PER_PAGE as MIN_CHARS } from '../lib/pdf-core.mjs';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';
const SHOTS = process.env.SHOTS || '/downloads/phase5-shots';
const FIXTURES = path.join(process.cwd(), 'test', 'fixtures');
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(process.cwd(), 'data', 'storage');
const STAMP = new Date().toISOString().slice(11, 19).replace(/:/g, '');
const SUBJECT_NAME = 'مادة محلية ' + STAMP;

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.error('local: FAIL — ' + message);
};
const ok = (message) => console.log('local: ' + message);

fs.mkdirSync(SHOTS, { recursive: true });
const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thakir-dl-'));

// ---------- أدوات صغيرة ----------

// أرقام السيرفر بتتقري من التطبيق نفسه (مسجّلين دخول)، مش من اتصال تاني بالقاعدة:
// قاعدة التطوير بتسمح باتصال واحد، وده اللي بيخلي الفحص يمشي على نفس اللي بيشوفه المستخدم.
async function serverState(page) {
  return page.evaluate(async () => {
    const res = await fetch('/api/library/summary', { headers: { accept: 'application/json' } });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, ...body };
  });
}

function numbersOf(state) {
  return {
    subjects: state?.counts?.subjects || 0,
    sources: state?.counts?.lectures || 0,
    pages: state?.counts?.pages || 0,
  };
}

function storageFiles() {
  const dir = STORAGE_DIR;
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const team of fs.readdirSync(dir)) {
    const full = path.join(dir, team);
    if (fs.statSync(full).isDirectory()) n += fs.readdirSync(full).length;
    else n += 1;
  }
  return n;
}

async function localCounts(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('thakir-local');
        open.onerror = () => reject(new Error('مش قادرين نفتح IndexedDB'));
        open.onsuccess = () => {
          const db = open.result;
          const names = ['subjects', 'sources', 'pages'];
          const tx = db.transaction(names, 'readonly');
          const out = {};
          let left = names.length;
          for (const name of names) {
            const req = tx.objectStore(name).count();
            req.onsuccess = () => {
              out[name] = req.result;
              left -= 1;
              if (left === 0) {
                db.close();
                resolve(out);
              }
            };
            req.onerror = () => reject(new Error('count فشل على ' + name));
          }
        };
      })
  );
}

async function localPages(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('thakir-local');
        open.onerror = () => reject(new Error('مش قادرين نفتح IndexedDB'));
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['pages'], 'readonly');
          const req = tx.objectStore('pages').getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result.map((row) => ({ sourceId: row.sourceId, number: row.number, len: (row.text || '').trim().length, ocr: !!row.ocrUsed })));
          };
          req.onerror = () => reject(new Error('قراءة الصفحات فشلت'));
        };
      })
  );
}

async function opfsFiles(page) {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('pdfs', { create: true });
    const names = [];
    for await (const name of dir.keys()) names.push(name);
    return names;
  });
}

async function wipeDevice(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      const req = indexedDB.deleteDatabase('thakir-local');
      req.onsuccess = resolve;
      req.onerror = resolve;
      req.onblocked = resolve;
    });
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('pdfs', { create: true });
    for await (const name of dir.keys()) await dir.removeEntry(name);
  });
}

async function waitFor(fn, { timeout = 60000, interval = 400, what = 'شرط' } = {}) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (err) {
      last = err;
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  throw new Error('استنينا ' + what + ' ومجاش' + (last ? ' (' + last.message + ')' : ''));
}

function unzipEntries(buffer) {
  // قارئ zip بسيط: بيرجّع أسماء الملفات وأحجامها من الفهارس المركزية
  const names = [];
  let pos = buffer.length - 22;
  while (pos >= 0 && buffer.readUInt32LE(pos) !== 0x06054b50) pos -= 1;
  if (pos < 0) throw new Error('مفيش فهرس zip');
  const count = buffer.readUInt16LE(pos + 10);
  let offset = buffer.readUInt32LE(pos + 16);
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error('فهرس zip مش سليم');
    const compressed = buffer.readUInt32LE(offset + 20);
    const uncompressed = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    names.push({ name, compressed, uncompressed });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return names;
}

function readZipEntry(buffer, wanted) {
  let pos = buffer.length - 22;
  while (pos >= 0 && buffer.readUInt32LE(pos) !== 0x06054b50) pos -= 1;
  const count = buffer.readUInt16LE(pos + 10);
  let offset = buffer.readUInt32LE(pos + 16);
  for (let i = 0; i < count; i++) {
    const method = buffer.readUInt16LE(offset + 10);
    const compressed = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (name === wanted) {
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtra = buffer.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtra;
      const data = buffer.subarray(start, start + compressed);
      return method === 0 ? data : zlib.inflateRawSync(data);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

// ---------- الفحوص ----------

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

let failed = false;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const cdp = await browser.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true });

  const ocrRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/local/ocr')) {
      ocrRequests.push({ method: request.method(), body: request.postData() || '' });
    }
  });

  // دخول
  await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
  await page.type('#email', EMAIL);
  await page.type('#password', PASSWORD);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type="submit"]')]);
  ok('دخلنا على ' + APP);

  const before = numbersOf(await serverState(page));
  const filesBefore = storageFiles();

  // ---------- 1) مادة محلية من غير صف على السيرفر ----------
  await page.goto(APP + '/library', { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid="local-subject-form"]', { timeout: 20000 });
  const warningVisible = await page.$('[data-testid="storage-warning"]');
  if (!warningVisible) fail('تحذير التخزين مش ظاهر في المكتبة');
  else ok('تحذير التخزين ظاهر في المكتبة');
  await page.screenshot({ path: path.join(SHOTS, 'local-library.png'), fullPage: false });
  const warningEl = await page.$('[data-testid="storage-warning"]');
  if (warningEl) await warningEl.screenshot({ path: path.join(SHOTS, 'storage-warning.png') });

  await page.type('#local-subject-name', SUBJECT_NAME);
  await page.click('[data-testid="local-subject-form"] button[type="submit"]');
  await waitFor(async () => {
    const text = await page.evaluate(() => document.body.innerText);
    return text.includes(SUBJECT_NAME);
  }, { what: 'المادة المحلية تظهر في المكتبة' });

  const subjectState = await serverState(page);
  const afterSubject = numbersOf(subjectState);
  const serverRow = (subjectState.subjects || []).filter((row) => row.name === SUBJECT_NAME).length;
  if (serverRow !== 0) fail('المادة المحلية اتعملها صف على السيرفر (' + serverRow + ')');
  else ok('المادة المحلية مالهاش صف في subjects');
  if (afterSubject.subjects !== before.subjects) fail('عدد مواد السيرفر اتغير: ' + before.subjects + ' → ' + afterSubject.subjects);
  else ok('عدد مواد السيرفر زي ما هو: ' + before.subjects);

  const idbAfterSubject = await localCounts(page);
  if (idbAfterSubject.subjects < 1) fail('المادة المحلية مش في IndexedDB');
  else ok('المادة المحلية في IndexedDB (subjects=' + idbAfterSubject.subjects + ')');

  // ---------- 2) PDF نصي بيتقرا في المتصفح ----------
  const subjectLink = await page.evaluateHandle((name) => {
    const rows = Array.from(document.querySelectorAll('[data-testid="local-subject-row"]'));
    return rows.find((row) => row.innerText.includes(name)) || null;
  }, SUBJECT_NAME);
  const subjectHref = await page.evaluate((el) => (el ? el.getAttribute('href') : null), subjectLink);
  if (!subjectHref) throw new Error('لينك المادة المحلية مش موجود');
  await page.goto(APP + subjectHref, { waitUntil: 'networkidle2' });

  const textPdf = path.join(FIXTURES, 'text-lecture.pdf');
  const input = await page.waitForSelector('[data-testid="local-file"]');
  await input.uploadFile(textPdf);
  await waitFor(async () => {
    const note = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="local-upload-note"]');
      return el ? el.innerText : '';
    });
    return note.includes('خلصت');
  }, { timeout: 90000, what: 'قراءة الـPDF النصي تخلص' });

  const pagesAfterText = await localPages(page);
  const textPages = pagesAfterText.filter((row) => row.len >= 40);
  if (pagesAfterText.length < 3) fail('صفحات الـPDF النصي مش محفوظة محلي (لقينا ' + pagesAfterText.length + ')');
  else ok('النص اتحفظ محلي: ' + pagesAfterText.length + ' صفحة، ' + textPages.length + ' فيها نص');
  if (!textPages.length) fail('مفيش نص في الصفحات المحلية');

  const afterText = numbersOf(await serverState(page));
  if (afterText.sources !== before.sources || afterText.pages !== before.pages) {
    fail('الاستخراج المحلي كتب على السيرفر: sources ' + before.sources + '→' + afterText.sources + '، pages ' + before.pages + '→' + afterText.pages);
  } else ok('الاستخراج المحلي ماكتبش أي صف على السيرفر');

  await page.screenshot({ path: path.join(SHOTS, 'local-subject.png') });

  // ---------- 3) صفحة ممسوحة: صورة للسيرفر مرة واحدة، ومن غير تخزين ----------
  const scanPdf = path.join(FIXTURES, 'scanned-lecture.pdf');
  const input2 = await page.waitForSelector('[data-testid="local-file"]');
  const sourcesBefore = numbersOf(await serverState(page)).sources;
  const filesBeforeOcr = storageFiles();
  // مصادر الجهاز اللي موجودة قبل الرفع: اللي بيظهر بعده هو المحاضرة الممسوحة
  const localSourceIdsBefore = new Set((await localPages(page)).map((row) => row.sourceId));
  await input2.uploadFile(scanPdf);
  await waitFor(async () => {
    const note = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="local-upload-note"]');
      return el ? el.innerText : '';
    });
    return note.includes('خلصت');
  }, { timeout: 180000, what: 'قراءة المحاضرة الممسوحة تخلص' });

  const ocrPages = (await localPages(page)).filter((row) => row.ocr && !localSourceIdsBefore.has(row.sourceId));
  if (!ocrRequests.length) fail('مفيش أي نداء لمسار القراءة على السيرفر');
  else ok('الصور راحت للسيرفر ' + ocrRequests.length + ' مرة');
  const withImages = ocrRequests.filter(
    (row) => row.body.includes('data:image/png') || row.body.includes('data:image/jpeg'),
  );
  if (withImages.length !== ocrRequests.length) fail('في نداء مش صور: ' + (ocrRequests.length - withImages.length));
  else ok('كل النداءات كانت صور مضغوطة');
  if (!ocrPages.length) fail('مفيش صفحة محلية اتقرت من صورة');
  else ok('النص رجع للجهاز: ' + ocrPages.length + ' صفحة من صور');

  const afterOcr = numbersOf(await serverState(page));
  const filesAfterOcr = storageFiles();
  if (afterOcr.sources !== sourcesBefore) fail('المسار خزّن محاضرة على السيرفر (' + sourcesBefore + ' → ' + afterOcr.sources + ')');
  else ok('مفيش محاضرة اتخزنت على السيرفر من المسار ده');
  if (filesAfterOcr !== filesBeforeOcr) fail('في ملف اتخزن في التخزين: ' + filesBeforeOcr + ' → ' + filesAfterOcr);
  else ok('التخزين زي ما هو: ' + filesAfterOcr + ' ملف');

  // ---------- 3ب) نفس المحاضرة من المسارين: عدد صفحات النص لازم يتساوى ----------
  // السيرفر: طبقة نص من pdfjs، وأي صفحة فاضية بتتقرا بـmupdf + tesseract.
  // الجهاز: نفس الحاجة بس المتصفح بيرندر والقراءة بتحصل على السيرفر من الصورة.
  const localRows = (await localPages(page)).filter((row) => !localSourceIdsBefore.has(row.sourceId));
  const localTextPages = localRows.filter((row) => row.len >= MIN_CHARS).length;
  const fixtureBytes = fs.readFileSync(scanPdf);
  const parsed = await extractPdf(fixtureBytes);
  if (!parsed.ok) fail('المسار على السيرفر مقدرش يقرا المحاضرة: ' + parsed.code);
  let serverTextPages = 0;
  for (const row of parsed.pages) {
    if (row.text.trim().length >= MIN_CHARS) {
      serverTextPages++;
      continue;
    }
    const out = await ocrPdfPage(fixtureBytes, row.number);
    if (out.ok && (out.text || '').trim().length >= MIN_CHARS) serverTextPages++;
  }
  if (localTextPages !== serverTextPages) {
    fail('القراءة المحلية مش زي السيرفر: الجهاز ' + localTextPages + ' صفحة نص، السيرفر ' + serverTextPages);
  } else ok('نفس عدد صفحات النص على الجهاز وعلى السيرفر: ' + localTextPages + ' من ' + localRows.length);

  // ---------- 4) تصدير ثم استيراد ----------
  await page.goto(APP + '/local/backup', { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid="backup-export"]');
  await page.click('[data-testid="backup-export"]');
  const zipPath = await waitFor(() => {
    const files = fs.readdirSync(downloadDir).filter((name) => name.endsWith('.zip') && !name.endsWith('.crdownload'));
    return files.length ? path.join(downloadDir, files[0]) : null;
  }, { timeout: 60000, what: 'ملف النسخة ينزل' });

  const zipBuffer = fs.readFileSync(zipPath);
  const entries = unzipEntries(zipBuffer);
  const manifestRaw = readZipEntry(zipBuffer, 'manifest.json');
  if (!manifestRaw) fail('النسخة مفيهاش manifest.json');
  const manifest = manifestRaw ? JSON.parse(manifestRaw.toString('utf8')) : null;
  const pdfEntries = entries.filter((entry) => entry.name.startsWith('pdfs/') && entry.name.endsWith('.pdf'));
  if (!manifest) {
    // مفيش داعي نكمل لو الملف مش سليم
  } else {
    if (manifest.counts.sources < 2) fail('النسخة فيها ' + manifest.counts.sources + ' محاضرة بس');
    else ok('النسخة فيها ' + manifest.counts.sources + ' محاضرة و' + manifest.counts.pages + ' صفحة');
    if (pdfEntries.length !== manifest.counts.sources) fail('ملفات الـPDF في النسخة (' + pdfEntries.length + ') مش مطابقة للمحاضرات (' + manifest.counts.sources + ')');
    else ok('كل محاضرة معاها ملف PDF جوّه النسخة');
  }
  await page.screenshot({ path: path.join(SHOTS, 'local-backup.png') });

  // جهاز تاني: نمسح كل حاجة محلية
  await wipeDevice(page);
  await page.goto(APP + '/library', { waitUntil: 'networkidle2' });
  const wiped = await localCounts(page);
  if (wiped.subjects || wiped.sources || wiped.pages) fail('مسح الجهاز مانفعش: ' + JSON.stringify(wiped));
  else ok('الجهاز اتمسح: مفيش مواد ولا محاضرات محلية');

  await page.goto(APP + '/local/backup', { waitUntil: 'networkidle2' });
  const importInput = await page.waitForSelector('[data-testid="backup-import"]');
  await importInput.uploadFile(zipPath);
  await waitFor(async () => !!(await page.$('[data-testid="backup-result"]')), { timeout: 60000, what: 'الاستيراد يخلص' });

  const restored = await localCounts(page);
  const restoredPages = await localPages(page);
  const restoredFiles = await opfsFiles(page);
  if (!manifest) {
    fail('مفيش manifest نقارن بيه بعد الاستيراد');
  } else {
    if (restored.subjects !== manifest.counts.subjects) fail('المواد المسترجعة ' + restored.subjects + ' مش ' + manifest.counts.subjects);
    if (restored.sources !== manifest.counts.sources) fail('المحاضرات المسترجعة ' + restored.sources + ' مش ' + manifest.counts.sources);
    if (restored.pages !== manifest.counts.pages) fail('الصفحات المسترجعة ' + restored.pages + ' مش ' + manifest.counts.pages);
    if (!restoredPages.some((row) => row.len >= 40)) fail('الصفحات المسترجعة مالهاش نص');
    if (restoredFiles.length !== manifest.counts.sources) fail('ملفات الـPDF المسترجعة ' + restoredFiles.length + ' مش ' + manifest.counts.sources);
    if (
      restored.subjects === manifest.counts.subjects &&
      restored.sources === manifest.counts.sources &&
      restored.pages === manifest.counts.pages &&
      restoredPages.some((row) => row.len >= 40) &&
      restoredFiles.length === manifest.counts.sources
    ) {
      ok('الاستيراد رجّع المكتبة كاملة: ' + restored.subjects + ' مادة، ' + restored.sources + ' محاضرة، ' + restored.pages + ' صفحة، ' + restoredFiles.length + ' ملف');
    }
  }
  await page.screenshot({ path: path.join(SHOTS, 'local-import.png') });

  // ---------- 5) تبديل الوضع: رفع مرة واحدة ----------
  await page.goto(APP + '/library', { waitUntil: 'networkidle2' });
  const link2 = await page.evaluateHandle((name) => {
    const rows = Array.from(document.querySelectorAll('[data-testid="local-subject-row"]'));
    return rows.find((row) => row.innerText.includes(name)) || null;
  }, SUBJECT_NAME);
  const href2 = await page.evaluate((el) => (el ? el.getAttribute('href') : null), link2);
  await page.goto(APP + href2, { waitUntil: 'networkidle2' });
  await page.waitForSelector('[data-testid="switch-to-server"]');
  await page.screenshot({ path: path.join(SHOTS, 'mode-switch-before.png') });
  const localBeforeSwitch = await localCounts(page);
  const localPagesBeforeSwitch = (await localPages(page)).length;
  await page.click('[data-testid="switch-to-server"]');
  await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 120000 }).catch(() => {});
  await waitFor(async () => {
    const url = page.url();
    return url.includes('/subjects/') && !url.includes('/local/');
  }, { timeout: 60000, what: 'التحويل يودينا لشاشة مادة السيرفر' });

  const switchState = await serverState(page);
  const serverSubjects = (switchState.subjects || []).filter((row) => row.name === SUBJECT_NAME);
  if (serverSubjects.length !== 1) fail('مادة السيرفر بعد التحويل: ' + serverSubjects.length + ' صف');
  else ok('المادة بقت مادة سيرفر واحدة (mode=' + serverSubjects[0].mode + ')');
  const serverSources = serverSubjects.length ? serverSubjects[0].source_count : 0;
  if (serverSources !== localBeforeSwitch.sources) {
    fail('الرفع عمل ' + serverSources + ' محاضرة بدل ' + localBeforeSwitch.sources);
  } else ok('كل محاضرة محلية اترفعت مرة واحدة: ' + serverSources);
  const serverPages = numbersOf(switchState).pages - before.pages;
  if (serverPages < localPagesBeforeSwitch) {
    fail('النص ماراحش للسيرفر كامل: ' + serverPages + ' صفحة بدل ' + localPagesBeforeSwitch);
  } else ok('النص وصل السيرفر: ' + serverPages + ' صفحة');

  const afterSwitchLocal = await localCounts(page);
  const afterSwitchFiles = await opfsFiles(page);
  if (afterSwitchLocal.subjects || afterSwitchLocal.sources) fail('المكتبة المحلية ماتمسحتش بعد التحويل: ' + JSON.stringify(afterSwitchLocal));
  else ok('المكتبة المحلية اتشالت بعد التحويل');
  if (afterSwitchFiles.length) fail('ملفات PDF فضلت على الجهاز بعد التحويل: ' + afterSwitchFiles.length);
  else ok('ملفات الـPDF اتشالت من الجهاز');

  // الضغط تاني (أو النداء بنفس الملف) مايعملش محاضرة تانية
  const bytes = fs.readFileSync(textPdf);
  const twiceResult = await page.evaluate(
    async ({ subjectId, base64, title }) => {
      const binary = atob(base64);
      const array = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) array[i] = binary.charCodeAt(i);
      const form = new FormData();
      form.set('file', new File([array], title + '.pdf', { type: 'application/pdf' }));
      form.set('pages', JSON.stringify([{ number: 1, text: 'نص' }]));
      form.set('subjectId', subjectId);
      const res = await fetch('/api/local/import', { method: 'POST', body: form });
      return { status: res.status, body: await res.json().catch(() => ({})) };
    },
    { subjectId: serverSubjects[0]?.id || '', base64: bytes.toString('base64'), title: 'text-lecture' }
  );
  const twiceState = await serverState(page);
  const twiceSources = ((twiceState.subjects || []).find((row) => row.name === SUBJECT_NAME) || {}).source_count || 0;
  if (!twiceResult.body?.duplicate) fail('الرفع التاني مااتعرفش إنه مكرر: ' + JSON.stringify(twiceResult.body));
  else if (twiceSources !== serverSources) fail('الرفع التاني عمل محاضرة زيادة: ' + serverSources + ' → ' + twiceSources);
  else ok('الرفع التاني اتعرف كمكرر، وعدد المحاضرات زي ما هو: ' + twiceSources);

  // شاشة مادة السيرفر بتبيّن الوضع (بنستنى المحتوى يترندر مش الهيكل الفاضي)
  const modePanel = await page
    .waitForSelector('[data-testid="subject-mode-panel"]', { timeout: 30000 })
    .catch(() => null);
  if (!modePanel) fail('لوحة الوضع مش ظاهرة في شاشة مادة السيرفر');
  else ok('لوحة الوضع ظاهرة في شاشة مادة السيرفر');
  await page.screenshot({ path: path.join(SHOTS, 'mode-switch-after.png') });
} catch (err) {
  failed = true;
  fail('الفحص وقع: ' + (err && err.message ? err.message : String(err)));
} finally {
  await browser.close().catch(() => {});
}

if (problems.length) {
  console.error('local: ' + problems.length + ' مشكلة');
  for (const problem of problems) console.error('  - ' + problem);
  process.exit(1);
}
console.log('local: ok — الوضع المحلي شغال على البناء الحقيقي (مادة محلية، قراءة في المتصفح، صور عبر السيرفر من غير تخزين، تصدير واستيراد، تبديل وضع مرة واحدة)');
process.exit(0);
