/** @type {import('next').NextConfig} */
import { ocrGlobs } from './scripts/trace-packages.mjs';

// ملفات بتتحمّل وقت التشغيل ومش باينة للتتبع وقت البناء (pdf.js وmupdf وtesseract).
// من غيرها الاستخراج والـOCR بيفشلوا على Vercel، وإحنا محليًا مش بنحسّ بحاجة.
const RUNTIME_FILES = [
  './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
  './node_modules/pdfjs-dist/standard_fonts/**',
  './node_modules/pdfjs-dist/cmaps/**',
  './assets/tessdata/**',
  // tesseract.js وكل تبعياته (bmp-js وzlibjs وnode-fetch وغيرها) — بتتحسب من package.json.
  // الـworker بيحمّل ملفاته بالمسار وقت التشغيل، فالتتبع الساكن مابيشوفهمش.
  ...ocrGlobs(),
];

const nextConfig = {
  // الساندبوكس بيموت لو أكتر من عامل بناء واحد
  experimental: { cpus: 1 },
  // شارة التطوير بتغطي الزاوية في اللقطات، ومش موجودة في الإنتاج أصلًا.
  devIndicators: false,
  // PGlite بيشتغل WebAssembly، فبيتحمّل كحزمة سيرفر مش بيتبندل
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'pdfjs-dist', 'mupdf', 'tesseract.js'],
  // الـOCR بيتنادى من مسار الـAPI ومن أكشن شاشة المحاضرة، فالاتنين محتاجين نفس الملفات
  outputFileTracingIncludes: {
    '/api/sources/**': RUNTIME_FILES,
    '/sources/**': RUNTIME_FILES,
    '/api/local/**': RUNTIME_FILES,
  },
};
export default nextConfig;
