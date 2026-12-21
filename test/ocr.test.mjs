// قبول المرحلة 3، الشريحة أ: صفحة ممسوحة تتقرا عربي، والتالف يفشل بهدوء.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ocrPdfPage, openPdf, renderPagePng, ocrPage, closeWorker } from '../lib/ocr.js';

const fixtures = path.join(process.cwd(), 'test', 'fixtures');
const read = (name) => fs.readFileSync(path.join(fixtures, name));
const ARABIC = /[\u0600-\u06FF]/;

test('صفحة ممسوحة تطلع نص عربي', async () => {
  const out = await ocrPdfPage(read('scanned-lecture.pdf'), 1);
  assert.equal(out.ok, true);
  assert.match(out.text, ARABIC);
  assert.ok(out.text.length >= 20, 'نص قصير: ' + out.text);
  assert.ok(out.confidence >= 40, 'ثقة منخفضة: ' + out.confidence);
});

test('الرندر بيرجّع صورة PNG سليمة', () => {
  const doc = openPdf(read('scanned-lecture.pdf'));
  const png = renderPagePng(doc, 1, 1);
  doc.destroy();
  assert.ok(png.length > 5000);
  assert.equal(png[0], 0x89);
  assert.equal(png[1], 0x50);
});

test('صفحة 3 بتتقري كمان، يعني الرقم بيتحترم', async () => {
  const out = await ocrPdfPage(read('scanned-lecture.pdf'), 3);
  assert.equal(out.ok, true);
  assert.equal(out.number, 3);
});

test('ملف تالف بيفشل من غير ما يرمي استثناء', async () => {
  const out = await ocrPdfPage(read('corrupt.pdf'), 1);
  assert.equal(out.ok, false);
  assert.equal(out.code, 'unreadable');
});

test('العامل بيقفل من غير أخطاء', async () => {
  await closeWorker();
  await closeWorker();
});
