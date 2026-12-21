// بوابة الدقة: البوابة كانت بتعدّي والبص شغال غلط، فبقت تقيس الجودة كمان.
// 1) صفحة معروفة النص: بتتقارن حرف بحرف، والبوابة تفشل لو الخطأ زاد عن الحد.
// 2) صفحة من الملف الحقيقي: الكلمات اللي كانت بتضيع لازم تكون موجودة.
import fs from 'node:fs';
import path from 'node:path';
import { openPdf, renderPage, ocrPage, closeWorker } from '../lib/ocr.js';
import { score, normalize } from './score.mjs';

const dir = path.join(process.cwd(), 'bench');
const CER_MAX = Number(process.env.OCR_CER_MAX || 5);
const WER_MAX = Number(process.env.OCR_WER_MAX || 10);
const MUST_HAVE = ['المذاكرة', 'النسخة الشخصية', 'الإيميل', 'كلمة السر'];

let failed = false;

const gt = fs.readFileSync(path.join(dir, 'gt.txt'), 'utf8');
const doc = openPdf(fs.readFileSync(path.join(dir, 'scan.pdf')));
const rendered = renderPage(doc, 1);
const out = await ocrPage(rendered.png);
const s = score(out.text, gt);
doc.destroy();

console.log(
  'accuracy: CER ' + (s.cer * 100).toFixed(1) + '% (الحد ' + CER_MAX + '%) · WER ' + (s.wer * 100).toFixed(1) + '% (الحد ' + WER_MAX + '%) · سكيل ' + rendered.scale.toFixed(2) + ' · ميل ' + rendered.angle + '° · ' + rendered.width + 'x' + rendered.height,
);
if (s.cer * 100 > CER_MAX) {
  console.error('accuracy: FAIL — الخطأ على الحروف زاد عن الحد');
  failed = true;
}
if (s.wer * 100 > WER_MAX) {
  console.error('accuracy: FAIL — الخطأ على الكلمات زاد عن الحد');
  failed = true;
}

// الصفحة الحقيقية: نفس الكلمات اللي ضاعت في النسخة اللي كانت لايف
const real = openPdf(fs.readFileSync(path.join(process.cwd(), 'test', 'fixtures', 'scanned-lecture.pdf')));
const realPage = renderPage(real, 1);
const realOut = await ocrPage(realPage.png);
real.destroy();
const text = normalize(realOut.text);
const missing = MUST_HAVE.filter((word) => !text.includes(normalize(word)));
if (missing.length) {
  console.error('accuracy: FAIL — كلمات ناقصة من صفحة المحاضرة الممسوحة: ' + missing.join('، '));
  failed = true;
} else {
  console.log('accuracy: صفحة المحاضرة الممسوحة فيها الكلمات المطلوبة (' + MUST_HAVE.join('، ') + ')');
}

// صفحة مايلة 4°: التصحيح لازم يشتغل، وإلا الدقة بتنهار (CER 38% من غير تصحيح)
const skewed = openPdf(fs.readFileSync(path.join(dir, 'skew4.pdf')));
const skewPage = renderPage(skewed, 1);
const skewOut = await ocrPage(skewPage.png);
const skewScore = score(skewOut.text, gt);
skewed.destroy();
console.log('accuracy: صفحة مايلة 4° — الزاوية ' + skewPage.angle + '° · CER ' + (skewScore.cer * 100).toFixed(1) + '%');
if (Math.abs(skewPage.angle) < 1.5) {
  console.error('accuracy: FAIL — الميل مااتقدّرش');
  failed = true;
}
if (skewScore.cer * 100 > 10) {
  console.error('accuracy: FAIL — تصحيح الميل مش شغال');
  failed = true;
}

await closeWorker();
if (failed) process.exit(1);
console.log('accuracy: ok');
process.exit(0);
