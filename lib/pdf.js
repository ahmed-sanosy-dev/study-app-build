// استخراج نص PDF على السيرفر: pdfjs ببناء Node، والنواة المشتركة في lib/pdf-core.mjs
// (نفس النواة بتستخدمها قراءة المتصفح في الوضع المحلي).
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { MIN_CHARS_PER_PAGE, textFromItems, pageText, extractPdfWith } from './pdf-core.mjs';

export { MIN_CHARS_PER_PAGE, textFromItems, pageText };

export async function extractPdf(buffer, { pdfjsLib = pdfjs } = {}) {
  return extractPdfWith(pdfjsLib, buffer);
}
