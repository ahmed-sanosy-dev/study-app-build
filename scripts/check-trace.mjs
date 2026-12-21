// بوابة التتبع: بتتأكد إن حزمة الدالة فيها كل اللي بيتحمّل وقت التشغيل، مش بس الملفات
// اللي كتبناها في الإعدادات.
//
// الدرس اللي خلّتنا نكتبها كده: عدّ الملفات عدّى، وtesseract.js كان جوّه الحزمة كامل،
// وبعدها وقع على فيرسل بـ"Cannot find module 'bmp-js'" لأن تبعياته ماهياش متتبعة.
// فالبوابة هنا بتمشي على require/import جوه الملفات المتتبعة، وبتقارن تبعيات كل حزمة
// المعلنة بالمتتبع، وبتفشل لو أي حزمة ناقصة.
import fs from 'node:fs';
import path from 'node:path';
import { ocrPackages, declaredDeps } from './trace-packages.mjs';

const ASSETS = [
  { name: 'extract', nft: '.next/server/app/api/sources/[id]/extract/route.js.nft.json', needed: ['pdf.worker.mjs', 'standard_fonts/', 'cmaps/'] },
  { name: 'ocr-route', nft: '.next/server/app/api/sources/[id]/ocr/route.js.nft.json', needed: ['assets/tessdata/ara.traineddata.gz'] },
  { name: 'source-page', nft: '.next/server/app/sources/[id]/page.js.nft.json', needed: ['assets/tessdata/ara.traineddata.gz'] },
];

const BUILTINS = new Set([
  'assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'constants', 'crypto', 'dgram', 'diagnostics_channel',
  'dns', 'domain', 'events', 'fs', 'http', 'http2', 'https', 'inspector', 'module', 'net', 'os', 'path', 'perf_hooks', 'process',
  'punycode', 'querystring', 'readline', 'repl', 'stream', 'string_decoder', 'timers', 'tls', 'trace_events', 'tty', 'url', 'util',
  'v8', 'vm', 'wasi', 'worker_threads', 'zlib',
]);

const REQUIRE_RE = /(?:require\s*\(\s*|from\s*|import\s*\(\s*)['"]([^'"]+)['"]/g;

function packageNameOf(spec) {
  if (!spec || spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('node:')) return null;
  if (spec.startsWith('data:')) return null;
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

let failed = false;

for (const route of ASSETS) {
  if (!fs.existsSync(route.nft)) {
    console.error('check-trace: مفيش بناء عند ' + route.nft + ' — شغّل next build الأول.');
    failed = true;
    continue;
  }
  const files = JSON.parse(fs.readFileSync(route.nft, 'utf8')).files || [];
  const problems = [];

  for (const needle of route.needed) {
    if (!files.some((file) => file.includes(needle))) problems.push('ناقص: ' + needle);
  }
  if (route.name === 'extract') {
    for (const needle of ['node_modules/mupdf/']) {
      if (!files.some((file) => file.includes(needle))) problems.push('ناقص: ' + needle);
    }
  }

  if (route.name !== 'extract') {
    // الحزم الموجودة فعليًا في الحزمة المتتبعة
    const present = new Set();
    for (const file of files) {
      const match = file.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//);
      if (match) present.add(match[1]);
    }

    const packages = ocrPackages();

    // 1) كل تبعية معلنة لأي حزمة في مجموعة الـOCR لازم تكون موجودة
    for (const name of packages) {
      for (const dep of declaredDeps(process.cwd(), name)) {
        if (!present.has(dep)) problems.push('تبعية معلنة ناقصة: ' + dep + ' (مطلوبة من ' + name + ')');
      }
    }

    // 2) وكل require حقيقي جوه ملف متتبع من المجموعة لازم يتحل لحزمة موجودة
    const rootDir = path.dirname(route.nft);
    const seenMissing = new Set();
    for (const file of files) {
      const match = file.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//);
      if (!match || !packages.includes(match[1])) continue;
      const real = path.resolve(rootDir, file);
      let text;
      try {
        if (fs.statSync(real).size > 2_000_000) continue;
        text = fs.readFileSync(real, 'utf8');
      } catch {
        continue;
      }
      if (!text.includes('require') && !text.includes('import')) continue;
      let m;
      while ((m = REQUIRE_RE.exec(text))) {
        const spec = m[1];
        if (spec.startsWith('node:')) continue;
        const name = packageNameOf(spec);
        if (!name || BUILTINS.has(name)) continue;
        if (!fs.existsSync(path.join(process.cwd(), 'node_modules', name))) continue;
        if (present.has(name)) continue;
        const key = name + ' ← ' + file.split('node_modules/').pop();
        if (seenMissing.has(key)) continue;
        seenMissing.add(key);
        problems.push('require مش متحل: ' + name + ' (من ' + file.split('node_modules/').pop() + ')');
      }
    }
  }

  if (problems.length) {
    console.error('check-trace: حزمة ' + route.name + ' فيها ' + problems.length + ' مشكلة:');
    for (const problem of problems) console.error('  - ' + problem);
    failed = true;
    continue;
  }
  console.log('check-trace: ' + route.name + ' ok — ' + files.length + ' ملف متتبع، وكل requires مجموعة الـOCR متحلّة');
}

if (failed) process.exit(1);
