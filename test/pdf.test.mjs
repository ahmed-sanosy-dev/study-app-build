// اختبارات القبول لنواة الاستخراج (lib/pdf.js) — بتتكتب قبل أي واجهة،
// لأن ده الملف اللي لو اتكسر مش هيبان غير في نص المحاضرة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPdf, MIN_CHARS_PER_PAGE } from '../lib/pdf.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => path.join(here, 'fixtures', name);
const read = (name) => new Uint8Array(fs.readFileSync(fixture(name)));

test('محاضرة 100 صفحة: 100 صفحة، بأرقام 1..100، كلها فيها نص', async () => {
  const result = await extractPdf(read('lecture-100.pdf'));
  assert.equal(result.ok, true);
  assert.equal(result.pageCount, 100);
  assert.equal(result.pages.length, 100);

  // أرقام الصفحات زي الملف: مفيش صفحة ضايعة ولا مكررة
  const numbers = result.pages.map((p) => p.number);
  assert.deepEqual(numbers, Array.from({ length: 100 }, (_, i) => i + 1));

  assert.equal(result.status, 'extracted');
  assert.equal(result.textPages, 100, 'كل صفحة لازم تطلع نص');
  assert.deepEqual(result.emptyPages, []);
  for (const page of result.pages) {
    assert.ok(page.text.length >= MIN_CHARS_PER_PAGE, 'صفحة ' + page.number + ' نصها قصير');
  }
});

test('صفحة 17: نصها الصح بالعربي، والعلامة مش في صفحة تانية', async () => {
  const result = await extractPdf(read('lecture-100.pdf'));
  const p17 = result.pages.find((p) => p.number === 17);
  const p18 = result.pages.find((p) => p.number === 18);
  assert.ok(p17, 'صفحة 17 مش موجودة');
  assert.match(p17.text, /PAGE-17-MARKER-OK/);
  assert.match(p17.text, /ده نص تجريبي للصفحة رقم/);
  assert.doesNotMatch(p18.text, /PAGE-17-MARKER-OK/);

  // الحروف العربية متجمعة صح: مفيش حروف مقلوبة ولا صور حروف متصلة فاضلة
  assert.doesNotMatch(p17.text, /[\uFE70-\uFEFF]/);
  assert.match(p17.text, /[\u0600-\u06FF]/);
});

test('ملف نصي عادي: الحالة «اتقرأت» ورقم كل صفحة زي الملف', async () => {
  const result = await extractPdf(read('text-lecture.pdf'));
  assert.equal(result.ok, true);
  assert.equal(result.status, 'extracted');
  assert.deepEqual(
    result.pages.map((p) => p.number),
    Array.from({ length: result.pageCount }, (_, i) => i + 1),
  );
  assert.ok(result.textPages > 0);
});

test('صفحة ممسوحة: بتتعلّم «محتاج OCR» مش صفحة فاضية ساكتة', async () => {
  const result = await extractPdf(read('scanned-lecture.pdf'));
  assert.equal(result.ok, true);
  assert.equal(result.status, 'ocr_needed');
  assert.equal(result.textPages, 0);
  assert.ok(result.pageCount > 0);
  // كل الصفحات معلّمة، فمفيش صفحة فاضية من غير حالة
  assert.equal(result.emptyPages.length, result.pageCount);
  assert.deepEqual(result.emptyPages, result.pages.map((p) => p.number));
});

test('ملف تالف: فشل برسالة، من غير انهيار ومن غير صفحات نص فاضي', async () => {
  const result = await extractPdf(read('corrupt.pdf'));
  assert.equal(result.ok, false);
  assert.equal(result.code, 'unreadable');
  assert.equal(result.pages.length, 0);
  assert.ok(result.message && result.message.length > 0, 'لازم رسالة توضح السبب');
});
