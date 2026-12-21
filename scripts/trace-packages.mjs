// حزم node_modules اللي لازم تتحزم مع الدالة عشان الـOCR يشتغل وقت التشغيل.
// بتتحسب من package.json (الحزمة وتبعياتها وتبعيات تبعياتها) بدل ما تتكتب بإيدينا،
// لأن الكتابة اليدوية هي اللي خلّت bmp-js ينقص على فيرسل بعد ما tesseract.js نفسه اتظبط.
import fs from 'node:fs';
import path from 'node:path';

// نقط البداية: محرّك القراءة وبياناته ورندر الصفحات
export const OCR_ENTRIES = ['tesseract.js', 'tesseract.js-core', 'mupdf'];

function readPkg(root, name) {
  const file = path.join(root, 'node_modules', name, 'package.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// كل الحزم المثبتة فعليًا في الشجرة، بنفس ترتيب الاكتشاف
export function ocrPackages(root = process.cwd(), entries = OCR_ENTRIES) {
  const seen = new Set();
  const queue = [...entries];
  while (queue.length) {
    const name = queue.shift();
    if (seen.has(name)) continue;
    const pkg = readPkg(root, name);
    if (!pkg) continue;
    seen.add(name);
    const deps = { ...(pkg.dependencies || {}), ...(pkg.optionalDependencies || {}) };
    for (const dep of Object.keys(deps)) queue.push(dep);
  }
  return [...seen];
}

export function ocrGlobs(root = process.cwd()) {
  return ocrPackages(root).map((name) => './node_modules/' + name + '/**');
}

// تبعيات كل حزمة كما هي مكتوبة في package.json، عشان البوابة تقارنها بالمتتبع
export function declaredDeps(root, name) {
  const pkg = readPkg(root, name);
  if (!pkg) return [];
  return Object.keys(pkg.dependencies || {});
}
