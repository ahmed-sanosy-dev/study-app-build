// استخراج النص في المتصفح: pdfjs بالبناء اللي بيشتغل في المتصفح، صفحة بصفحة،
// وبحفظ بعد كل جزء. الصفحات اللي مالهاش نص (صور) بتروح للسيرفر مرة واحدة كصور
// مضغوطة، والسيرفر بيرجّع النص من غير ما يخزّن حاجة.
import { pageText, MIN_CHARS_PER_PAGE } from '../pdf-core.mjs';
import { getLocalSource, updateLocalSource, putLocalPages, getLocalPages } from './db.mjs';
import { readPdf } from './opfs.mjs';

// حدود الجهاز: 20 صفحة في المرة، وحفظ بعد كل جزء (الخطة §9.4)
export const CHUNK_PAGES = 20;
export const OCR_PAGES_PER_CALL = 4;
// دقة الصورة اللي بتروح للسيرفر: أقصى ضلع 2200، وبعدها تحويل لتدرج رمادي
// وثنائية (Otsu) قبل الترميز. السبب مقاس: نفس الصفحة بترندر في المتصفح طلعت
// 9 حروف على JPEG ملوّن، و54 حرف بعد الثنائية، والسيرفر بيطلع 55 من نفس الصفحة.
export const OCR_MAX_EDGE = 3000;
// عتبة الثنائية بتتزح عن Otsu بـ12 درجة. مقاس على صفحة مسح: Otsu نفسه (157) بيدي
// 9 حروف، و+12 (169) بيدي 54، والسيرفر بيدي 55 من نفس الصفحة. النافذة الشغالة
// 165-180، فالزح 12 في نصها.
export const OCR_THRESHOLD_OFFSET = 12;
// صفحة رجعت نص قصير (1-39 حرف) بتتعاد بزح أكبر، وبناخد الأطول. صفحات مفيش فيها
// نص خالص (0 حرف) مش بتتعاد، عشان المسح الفاضي مايكلّفش نداء زيادة.
export const OCR_RETRY_MAX_CHARS = 40;

let pdfjsPromise = null;

async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/build/pdf.mjs').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = '/pdf/pdf.worker.min.mjs';
      return mod;
    });
  }
  return pdfjsPromise;
}

export async function openLocalPdf(blob) {
  const pdfjs = await getPdfjs();
  const data = new Uint8Array(await blob.arrayBuffer());
  return pdfjs.getDocument({ data, isEvalSupported: false }).promise;
}

// تدرج رمادي + عتبة Otsu: نفس اللي بيعمله محرّك القراءة على السيرفر في الصور
// النضيفة، بس على الجهاز. الثنائية بتشيل فروق الترميز (كانفس ضد mupdf) اللي
// بتخلي tesseract يقرا سطر واحد بس من صفحة كاملة.
export function otsuThreshold(gray) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let bestVar = -1;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > bestVar) {
      bestVar = between;
      best = t;
    }
  }
  return best;
}

function binarizeCanvas(context, width, height, offset) {
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
  }
  const threshold = Math.max(0, Math.min(255, otsuThreshold(gray) + offset));
  for (let p = 0, i = 0; p < gray.length; p++, i += 4) {
    const value = gray[p] > threshold ? 255 : 0;
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}

async function pageImage(page, thresholdOffset = OCR_THRESHOLD_OFFSET) {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(3, OCR_MAX_EDGE / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport, canvas }).promise;
  binarizeCanvas(context, canvas.width, canvas.height, thresholdOffset);
  // PNG مش JPEG: الصورة بعد الثنائية بقت لونين، فـPNG بيطلع أصغر ومن غير فقد
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error('ترندر الصفحة فشل');
  return blob;
}

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('قراءة الصورة فشلت'));
    reader.readAsDataURL(blob);
  });
}

// الصور بتطلع من الجهاز للسيرفر مرة واحدة، والنص بيرجع. مفيش تخزين على السيرفر.
async function ocrPagesOnServer(pages) {
  const payload = [];
  for (const item of pages) {
    payload.push({ number: item.number, image: await blobToDataUrl(item.blob) });
  }
  const res = await fetch('/api/local/ocr', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pages: payload }),
  });
  if (!res.ok) throw new Error('قراءة الصور على السيرفر فشلت (' + res.status + ')');
  const data = await res.json();
  const byNumber = new Map((data.pages || []).map((row) => [row.number, row]));
  return pages.map((item) => {
    const row = byNumber.get(item.number);
    return { number: item.number, text: row?.text || '', ocrUsed: true };
  });
}

// بيقرا من أول صفحة ناقصة لحد الآخر، أو لحد ما الأجزاء تخلص.
// بيرجّع stopped=true لو وقف في نص الطريق (وقت أو خطأ)، والتقدم محفوظ.
export async function extractLocalSource({ sourceId, onProgress = () => {}, chunkPages = CHUNK_PAGES }) {
  const source = await getLocalSource(sourceId);
  if (!source) return { ok: false, error: 'المحاضرة مش في المكتبة المحلية.' };
  const blob = await readPdf(sourceId);
  if (!blob) return { ok: false, error: 'ملف الـPDF مش موجود على الجهاز.' };

  let doc;
  try {
    doc = await openLocalPdf(blob);
  } catch (err) {
    await updateLocalSource(sourceId, { status: 'failed' });
    return { ok: false, error: 'الملف مقروءش: ' + (err?.message || String(err)) };
  }

  const total = doc.numPages;
  let cursor = Math.min(Math.max(Number(source.cursor) || 0, 0), total);
  await updateLocalSource(sourceId, { pageCount: total, status: cursor >= total ? source.status : 'extracting' });
  onProgress({ total, cursor, done: false });

  let stopped = null;
  try {
    while (cursor < total) {
      const from = cursor + 1;
      const to = Math.min(cursor + Math.max(1, chunkPages), total);
      const rows = [];
      const needOcr = [];

      for (let number = from; number <= to; number++) {
        const page = await doc.getPage(number);
        let text = '';
        try {
          const content = await page.getTextContent();
          const { textFromItems } = await import('../pdf-core.mjs');
          text = textFromItems(content.items);
        } catch {}
        if (text.trim().length < MIN_CHARS_PER_PAGE) {
          needOcr.push({ number, page, blob: await pageImage(page) });
        } else {
          try {
            page.cleanup();
          } catch {}
        }
        rows.push({ number, text, ocrUsed: false });
      }

      for (let i = 0; i < needOcr.length; i += OCR_PAGES_PER_CALL) {
        const batch = needOcr.slice(i, i + OCR_PAGES_PER_CALL);
        const read = await ocrPagesOnServer(batch);
        const retry = [];
        for (const item of read) {
          const row = rows.find((r) => r.number === item.number);
          if (row) {
            row.text = item.text || row.text;
            row.ocrUsed = !!item.text;
          }
          const short = (item.text || '').trim().length;
          if (short > 0 && short < OCR_RETRY_MAX_CHARS) {
            const src = batch.find((b) => b.number === item.number);
            if (src) retry.push(src);
          }
        }
        if (retry.length) {
          const again = [];
          for (const src of retry) {
            again.push({ number: src.number, page: src.page, blob: await pageImage(src.page, OCR_THRESHOLD_OFFSET * 2) });
          }
          const second = await ocrPagesOnServer(again);
          for (const item of second) {
            const row = rows.find((r) => r.number === item.number);
            if (row && (item.text || '').trim().length > row.text.trim().length) {
              row.text = item.text;
              row.ocrUsed = true;
            }
          }
          for (const src of again) {
            try {
              src.page.cleanup();
            } catch {}
          }
        }
        for (const src of batch) {
          try {
            src.page.cleanup();
          } catch {}
        }
        onProgress({ total, cursor: to, done: false, ocr: i + batch.length });
      }

      await putLocalPages(sourceId, rows);
      cursor = to;
      await updateLocalSource(sourceId, { cursor, pageCount: total, status: cursor >= total ? 'extracted' : 'extracting' });
      onProgress({ total, cursor, done: cursor >= total });
    }
  } catch (err) {
    stopped = err?.message || String(err);
    await updateLocalSource(sourceId, { cursor, pageCount: total, status: 'extracting' });
  } finally {
    await doc.destroy().catch(() => {});
  }

  const pages = await getLocalPages(sourceId);
  const withText = pages.filter((row) => row.text.trim().length >= MIN_CHARS_PER_PAGE).length;
  const status = cursor >= total ? (withText ? 'extracted' : 'ocr_needed') : 'extracting';
  await updateLocalSource(sourceId, { status, pageCount: total, cursor });

  return {
    ok: !stopped,
    stopped,
    status,
    total,
    cursor,
    done: cursor >= total,
    textPages: withText,
    ocrPages: pages.filter((row) => row.ocrUsed).length,
  };
}
