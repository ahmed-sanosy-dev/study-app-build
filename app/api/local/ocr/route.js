// قراءة صفحة ممسوحة للوضع المحلي: المتصفح بيبعت الصور المضغوطة، والسيرفر بيقراها
// ويرجّع النص. مفيش أي تخزين هنا: لا Storage ولا صفوف. الصور بتعدي وبتتنسى.
// نفس محرّك القراءة اللي مسار المحاضرة بيستخدمه (lib/ocr.js)، ونفس حدود الوقت.
import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

const MAX_PAGES = 6;
const MAX_BYTES = 6 * 1024 * 1024;

function decodeImage(value) {
  const text = String(value || '');
  const base64 = text.startsWith('data:') ? text.slice(text.indexOf(',') + 1) : text;
  const bytes = Buffer.from(base64, 'base64');
  if (!bytes.length) throw new Error('صورة فاضية');
  if (bytes.length > MAX_BYTES) throw new Error('الصورة أكبر من الحد');
  return bytes;
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'مفيش بيانات' }, { status: 400 });
  }
  const pages = Array.isArray(body?.pages) ? body.pages.slice(0, MAX_PAGES) : [];
  if (!pages.length) return NextResponse.json({ ok: false, error: 'مفيش صفحات' }, { status: 400 });

  const result = await withUser(async () => {
    const out = [];
    for (const page of pages) {
      const number = Number(page?.number);
      try {
        const bytes = decodeImage(page?.image);
        // استيراد وقت التشغيل: mupdf وtesseract بيجهزوا wasm لحظة الاستيراد،
        // ولو اتحمّلوا وقت البناء بتفشل جمع بيانات الصفحة.
        const { ocrPage } = await import('../../../../lib/ocr.js');
        const read = await ocrPage(bytes, { timeoutMs: Number(body?.timeoutMs) || 45000 });
        out.push({ number, text: read.text, confidence: read.confidence, ok: true });
      } catch (err) {
        out.push({ number, text: '', confidence: 0, ok: false, error: String(err && err.message) });
      }
    }
    return out;
  });

  if (!result) return NextResponse.json({ ok: false, error: 'مش داخل' }, { status: 401 });
  const read = result.filter((p) => p.ok).length;
  return NextResponse.json({ ok: read > 0, pages: result, stored: false });
}
