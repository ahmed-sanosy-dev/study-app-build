// نواة قراءة الـPDF: تجميع السطور من مواضع الحروف، ترتيب منطقي للعربي، ثم NFKC.
// الملف ده مالوش أي import: بياخد مكتبة pdfjs من برّه (بناء Node أو بناء المتصفح)،
// عشان نفس الكود يشتغل في السيرفر (lib/pdf.js) وفي المتصفح (lib/local/extract.mjs).

// أقل عدد حروف تعتبر الصفحة بعده نصية (أقل من كده = صفحة صور)
export const MIN_CHARS_PER_PAGE = 40;

const RTL_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const PRESENTATION_RE = /[\uFB50-\uFDFF\uFE70-\uFEFF]/;
const BASE_ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const LTR_RE = /[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF]/;

function isLtrItem(text) {
  return !RTL_RE.test(text) && LTR_RE.test(text);
}

// بعض ملفات PDF (زي اللي كروم بيطبعها) بتطلع الحروف العربي بصورها المتصلة
// وبترتيب بصري (من الشمال لليمين). الدالة دي بترجّع السطر لترتيبه المنطقي:
//  1) بتقلب ترتيب القطع في السطر (فالكلمات ترجع لترتيبها الطبيعي)
//  2) القطعة اللي كلها صور حروف بتتقلب حروفها (الكلمة ترجع منطقية)
//  3) القطع اللي فيها حروف عربي أساسية أصلاً بترتيب منطقي، فبتتساب زي ما هي
//  4) الكلمات اللاتينية والأرقام بتفضل بترتيبها
function toLogicalLine(items) {
  const seq = items.slice().reverse();
  let i = 0;
  while (i < seq.length) {
    if (isLtrItem(seq[i].str)) {
      let j = i;
      while (j < seq.length && isLtrItem(seq[j].str)) j++;
      if (j - i > 1) seq.splice(i, j - i, ...seq.slice(i, j).reverse());
      i = j;
    } else i++;
  }
  return seq
    .map((item) => {
      const text = item.str;
      const isGlyphRun = PRESENTATION_RE.test(text) && !BASE_ARABIC_RE.test(text);
      return isGlyphRun ? Array.from(text).reverse().join('') : text;
    })
    .join('')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
}

function lineText(items) {
  const raw = items.map((i) => i.str).join('');
  const hasArabic = RTL_RE.test(raw);
  if (!hasArabic) return raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  // لو مفيش صور حروف متصلة، يبقى النص أصلاً منطقي
  if (!PRESENTATION_RE.test(raw)) return raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  return toLogicalLine(items);
}

export function textFromItems(items) {
  const lines = [];
  for (const item of items) {
    if (!item || typeof item.str !== 'string' || item.str.length === 0) continue;
    const y = Math.round(item.transform[5] * 2) / 2;
    let line = lines.find((l) => Math.abs(l.y - y) < 2.5);
    if (!line) {
      line = { y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
  }
  lines.sort((a, b) => b.y - a.y);
  return lines.map((line) => lineText(line.items)).filter(Boolean).join('\n');
}

// صفحة واحدة من مستند مفتوح
export async function pageText(doc, number) {
  const page = await doc.getPage(number);
  try {
    const content = await page.getTextContent();
    return textFromItems(content.items);
  } finally {
    try {
      page.cleanup();
    } catch {}
  }
}

// المستند كله: نفس اللي بيتعمل في المتصفح بس مرة واحدة
export async function extractPdfWith(pdfjsLib, buffer) {
  let doc;
  try {
    doc = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      isEvalSupported: false,
      disableFontFace: true,
    }).promise;
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    const code = /password|encrypt/i.test(message) ? 'encrypted' : 'unreadable';
    return { ok: false, code, message, pages: [] };
  }

  const pages = [];
  let textPages = 0;
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const text = await pageText(doc, i);
      if (text.length >= MIN_CHARS_PER_PAGE) textPages++;
      pages.push({ number: i, text });
    }
  } catch (err) {
    await doc.destroy().catch(() => {});
    return { ok: false, code: 'unreadable', message: String(err && err.message ? err.message : err), pages };
  }
  await doc.destroy().catch(() => {});

  const status = pages.length === 0 ? 'failed' : textPages === 0 ? 'ocr_needed' : 'extracted';
  const emptyPages = pages.filter((p) => p.text.length < MIN_CHARS_PER_PAGE).map((p) => p.number);
  return { ok: true, pages, status, textPages, emptyPages, pageCount: pages.length };
}
