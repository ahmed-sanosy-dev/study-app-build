// تشغيل OCR على صفحة PDF: mupdf (WASM) بيرندر الصفحة لصورة، وtesseract.js بيقراها.
// كل حاجة محليّة: بيانات العربي في assets/tessdata، ومفيش أي مفتاح ولا حساب ولا تكلفة.
//
// قرارات الرندر (متقاسة في bench/ — الأرقام في README):
// - سكيل 3 مش 2: عند 2 كنا بنصغّر المسح قبل ما المحرّك يشوفه، وكلمات كانت بتضيع.
// - رمادي: نفس الدقة وأرخص.
// - سقف بكسلات على الضلع الطويل: صفحة كبيرة ماتاكلش الذاكرة.
// - تصحيح الميل بس لو الميل 1.5 درجة أو أكتر، بمصفوفة mupdf نفسها (مفيش مكتبة زيادة).
//
// قاعدة الوقت: كل نداء للـworker ليه سقف. العامل لما بيقع بيرمي استثناء في الـthread
// بتاعه وrecognize بيفضل معلّق للأبد، فالسقف ده اللي بيرجّع التحكم بدل ما الدالة تتعلّق.
import path from 'node:path';
import * as mupdf from 'mupdf';
import { createWorker } from 'tesseract.js';

const LANGS = 'ara';
const langPath = process.env.TESSDATA_DIR || path.join(process.cwd(), 'assets', 'tessdata');
export const OCR_PAGE_TIMEOUT_MS = Number(process.env.OCR_PAGE_TIMEOUT_MS || 30000);

// إعدادات الرندر
export const OCR_SCALE = Number(process.env.OCR_SCALE || 3);
export const OCR_MAX_EDGE_PX = Number(process.env.OCR_MAX_EDGE_PX || 2600);
export const OCR_DESKEW_MIN_DEG = Number(process.env.OCR_DESKEW_MIN_DEG || 1.5);
// وضع تقسيم الصفحة: tesseract.js الافتراضي SINGLE_BLOCK (6)، وده متقاس أسوأ بكتير
// على صفحات المحاضرات (CER 14.8% مقابل 4.2% لـAUTO). بنثبته صريح عشان مايتغيرش مع ترقية.
export const OCR_PSM = process.env.OCR_PSM || '3';

let workerPromise = null;
let workerError = null;

function timeoutError(label, ms) {
  const err = new Error(label + ' عدّى ' + ms + 'ms من غير نتيجة');
  err.code = 'ETIMEDOUT';
  return err;
}

function withTimeout(promise, ms, label) {
  if (!Number.isFinite(ms) || ms <= 0) return promise;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(timeoutError(label, ms)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function getWorker() {
  if (!workerPromise) {
    workerError = null;
    workerPromise = (async () => {
      const worker = await createWorker(LANGS, 1, {
        langPath,
        gzip: true,
        cachePath: process.env.TESS_CACHE || path.join(process.cwd(), 'data', 'tess-cache'),
        errorHandler: (err) => {
          workerError = err;
        },
      });
      await worker.setParameters({ tessedit_pageseg_mode: OCR_PSM });
      return worker;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

// العامل بعد أي فشل أو سقف وقت مش مضمون، فبنقفله ونسيب الضغطة الجاية تبدأ نضيف
export async function resetWorker() {
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  try {
    const worker = await withTimeout(pending, 2000, 'terminate');
    await withTimeout(worker.terminate(), 2000, 'terminate');
  } catch {}
}

export function openPdf(bytes) {
  return mupdf.Document.openDocument(new Uint8Array(bytes), 'application/pdf');
}

// تقدير ميل الصفحة: بنلف حوالين زوايا صغيرة ونختار اللي بيخلي صفوف الحبر أحدّ
// (تباين توزيع الحبر على السطور أعلى ما يكون لما السطور تبقى أفقية).
export function estimateSkew(samples, width, height, { from = -6, to = 6, step = 0.5 } = {}) {
  let bestAngle = 0;
  let bestScore = -1;
  for (let angle = from; angle <= to; angle += step) {
    const tan = Math.tan((angle * Math.PI) / 180);
    const rows = new Float64Array(height);
    for (let y = 0; y < height; y += 2) {
      const base = y * width;
      for (let x = 0; x < width; x += 2) {
        if (samples[base + x] > 128) continue;
        const shifted = Math.round(y + x * tan);
        if (shifted >= 0 && shifted < height) rows[shifted]++;
      }
    }
    let mean = 0;
    for (let y = 0; y < height; y++) mean += rows[y];
    mean /= height;
    let variance = 0;
    for (let y = 0; y < height; y++) variance += (rows[y] - mean) * (rows[y] - mean);
    if (variance > bestScore) {
      bestScore = variance;
      bestAngle = angle;
    }
  }
  return bestAngle;
}

// صفحة رقمها يبدأ من 1 زي باقي التطبيق. بترجّع الصورة ومعاها السكيل والزاوية الفعلية.
export function renderPage(doc, number, options = {}) {
  const { scale = OCR_SCALE, maxEdgePx = OCR_MAX_EDGE_PX, deskew = true, minAngle = OCR_DESKEW_MIN_DEG } = options;
  const page = doc.loadPage(number - 1);

  let widthPt = 0;
  let heightPt = 0;
  try {
    const bounds = page.getBounds();
    widthPt = Math.abs(bounds[2] - bounds[0]);
    heightPt = Math.abs(bounds[3] - bounds[1]);
  } catch {}
  const longest = Math.max(widthPt, heightPt);
  const capped = longest > 0 ? Math.min(scale, maxEdgePx / longest) : scale;
  const effective = capped > 0.2 ? capped : scale;

  let angle = 0;
  if (deskew) {
    try {
      const probeScale = Math.min(1, effective);
      const probe = page.toPixmap(mupdf.Matrix.scale(probeScale, probeScale), mupdf.ColorSpace.DeviceGray, false, true);
      const found = estimateSkew(probe.getPixels(), probe.getWidth(), probe.getHeight());
      // الزاوية اللي راجعة من التقدير هي زاوية التصحيح نفسها (متحققة على صفحة مايلة 4°)
      if (Math.abs(found) >= minAngle) angle = found;
    } catch {}
  }

  let matrix = mupdf.Matrix.scale(effective, effective);
  if (angle) {
    // اللف حوالين مركز الصفحة، وإلا المحتوى بيتزح برّه الإطار
    const cx = widthPt ? (widthPt / 2) : 0;
    const cy = heightPt ? (heightPt / 2) : 0;
    const centered = mupdf.Matrix.concat(
      mupdf.Matrix.concat(mupdf.Matrix.translate(-cx, -cy), mupdf.Matrix.rotate(angle)),
      mupdf.Matrix.translate(cx, cy),
    );
    matrix = mupdf.Matrix.concat(centered, matrix);
  }
  const pixmap = page.toPixmap(matrix, mupdf.ColorSpace.DeviceGray, false, true);
  // نسبة الحبر: بتفرّق بين صفحة فاضية (ثقة صفر بس مفيش حبر) وصفحة صعبة (حبر ومفيش نص)،
  // والتمريرة التانية بتحتاجها عشان ماتصرفش حصة على صفحات فاضية.
  const samples = pixmap.getPixels();
  let dark = 0;
  let counted = 0;
  for (let i = 0; i < samples.length; i += 16) {
    counted++;
    if (samples[i] < 160) dark++;
  }
  return {
    png: pixmap.asPNG(),
    scale: effective,
    angle,
    width: pixmap.getWidth(),
    height: pixmap.getHeight(),
    inkRatio: counted ? dark / counted : 0,
  };
}

// متوافق مع النداء القديم: بترجّع الـPNG بس
export function renderPagePng(doc, number, scaleOrOptions = OCR_SCALE) {
  const options = typeof scaleOrOptions === 'number' ? { scale: scaleOrOptions, deskew: false } : scaleOrOptions;
  return renderPage(doc, number, options).png;
}

// صفحة واحدة: النص اللي اتقرا ودرجة الثقة، بسقف وقت على التجهيز وعلى القراءة
export async function ocrPage(png, { timeoutMs = OCR_PAGE_TIMEOUT_MS } = {}) {
  let worker;
  try {
    worker = await withTimeout(getWorker(), timeoutMs, 'تجهيز المحرّك');
    const { data } = await withTimeout(worker.recognize(png), timeoutMs, 'قراءة الصفحة');
    return { text: (data.text || '').replace(/\s+/g, ' ').trim(), confidence: Math.round(data.confidence || 0) };
  } catch (err) {
    await resetWorker();
    const reason = workerError && workerError.message ? workerError.message : '';
    if (reason && !String(err && err.message).includes(reason)) {
      err.message = String(err && err.message) + ' — ' + reason;
    }
    throw err;
  }
}

export async function ocrPdfPage(bytes, number, { scale, timeoutMs, deskew } = {}) {
  let doc;
  try {
    doc = openPdf(bytes);
  } catch (err) {
    return { ok: false, code: 'unreadable', message: String(err && err.message ? err.message : err) };
  }
  try {
    const rendered = renderPage(doc, number, { scale, deskew });
    const out = await ocrPage(rendered.png, { timeoutMs });
    return { ok: true, number, scale: rendered.scale, angle: rendered.angle, ...out };
  } catch (err) {
    return {
      ok: false,
      code: err && err.code === 'ETIMEDOUT' ? 'timeout' : 'unreadable',
      message: String(err && err.message ? err.message : err),
    };
  } finally {
    try {
      doc.destroy();
    } catch {}
  }
}

export async function closeWorker() {
  if (workerPromise) {
    const worker = await workerPromise;
    await worker.terminate().catch(() => {});
    workerPromise = null;
  }
}
