// إثبات إن فحوص المرحلة 5 بتفشل لما الحاجة تكسر — زي ما عملنا مع الأيقونة والدقة.
// بنكسر ست حاجات متعمدة في الكود (كل واحدة بتخص فحص)، بنبني، وبنشغّل نفس سكربت
// الفحص على البناء المكسور. لو أي فحص مااشتكاش، الإثبات نفسه يفشل.
//
//   node scripts/check-local-failproof.mjs
//
// الكسر بيتم في مكانه (نسخة من الكود في مجلد تاني مش هتبني، لأن تيربوباك بيمنع
// قراءة node_modules من برّه مجلد المشروع)، وكل ملف بيتاخد منه نسخة قبل الكسر
// وبترجع زي ما هي في الآخر، وبعدها بيتبني البناء السليم تاني.
// ملاحظة: بيوقف سيرفر التطوير على 3100 ويرجّعه، لأن قاعدة التطوير بتسمح باتصال واحد.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const DB_ENV = 'postgres://postgres@127.0.0.1:5433/postgres';
const APP = 'http://127.0.0.1:3101';

const FAULTS = [
  {
    name: 'مادة محلية بتعمل صف على السيرفر',
    file: 'components/local/local-library.jsx',
    from: '      const subject = await createLocalSubject({ name: clean, scope });',
    to: '      const subject = await createLocalSubject({ name: clean, scope });\n      await fetch("/api/local/subject", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: clean, scope }) });',
    expect: 'المادة المحلية اتعملها صف على السيرفر',
  },
  {
    name: 'النص مش بيتحفظ على الجهاز',
    file: 'lib/local/extract.mjs',
    from: '      await putLocalPages(sourceId, rows);',
    to: '      void putLocalPages;\n      void rows;',
    expect: 'صفحات الـPDF النصي مش محفوظة محلي',
  },
  {
    name: 'الصفحات الممسوحة مش بتتبعت للسيرفر',
    file: 'lib/local/extract.mjs',
    from: '        const read = await ocrPagesOnServer(batch);',
    to: '        const read = [];',
    expect: 'مفيش أي نداء لمسار القراءة على السيرفر',
  },
  {
    name: 'النسخة بتطلع من غير صفحات',
    file: 'lib/local/backup.mjs',
    from: '    pages,\n    artifacts,',
    to: '    pages: [],\n    artifacts,',
    expect: 'الصفحات المسترجعة',
  },
  {
    name: 'القراءة المحلية أضعف من السيرفر',
    file: 'lib/local/extract.mjs',
    from: 'export const OCR_THRESHOLD_OFFSET = 12;',
    to: 'export const OCR_THRESHOLD_OFFSET = 0;',
    expect: 'القراءة المحلية مش زي السيرفر',
  },
  {
    name: 'الرفع مايعرفش إن الملف مكرر',
    file: 'lib/upload.mjs',
    from: '  if (existing) return { duplicate: true, source: existing };',
    to: '  void existing;',
    expect: 'الرفع التاني',
  },
];

function sh(command, args, options = {}) {
  return spawnSync(command, args, { encoding: 'utf8', ...options });
}

function stopApp() {
  sh('bash', ['-lc', "pkill -f 'next[-]server' 2>/dev/null || true"]);
}

// السيرفر بيتفتح detached: spawnSync بيستنى قناة الإخراج تتقفل، والسيرفر بيفضل ماسكها
// فالسكربت بيعلّق للأبد. detached + stdio ملف بنحل المشكلة دي.
function startApp(port) {
  const log = fs.openSync('/tmp/failproof-app.log', 'a');
  const child = spawn(
    'bash',
    ['-lc', `cd ${root} && exec env DATABASE_URL=${DB_ENV} PGSSLMODE=disable PG_POOL_MAX=1 SESSION_SECRET=dev-secret-change-me npx next start -p ${port}`],
    { detached: true, stdio: ['ignore', log, log] }
  );
  child.unref();
  for (let i = 0; i < 60; i++) {
    const out = sh('bash', ['-lc', `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:${port}/login || true`]);
    if ((out.stdout || '').trim() === '200') return true;
    sh('bash', ['-lc', 'sleep 1']);
  }
  return false;
}

const problems = [];
const backups = new Map();

try {
  for (const fault of FAULTS) {
    const file = path.join(root, fault.file);
    const source = fs.readFileSync(file, 'utf8');
    if (!backups.has(file)) backups.set(file, source);
    if (!source.includes(fault.from)) {
      problems.push('مش لاقيين مكان الكسر في ' + fault.file + ': ' + fault.name);
      continue;
    }
    fs.writeFileSync(file, source.replace(fault.from, fault.to));
    console.log('failproof: كسرنا — ' + fault.name);
  }
  if (problems.length) throw new Error(problems.join('; '));

  console.log('failproof: بنبني النسخة المكسورة');
  const build = sh('bash', ['-lc', `cd ${root} && npm run build > /tmp/failproof-build.log 2>&1`]);
  if (build.status !== 0) throw new Error('بناء النسخة المكسورة فشل: /tmp/failproof-build.log');

  stopApp();
  sh('bash', ['-lc', 'sleep 1']);
  if (!startApp(3101)) throw new Error('سيرفر النسخة المكسورة ماقامش: /tmp/failproof-app.log');

  console.log('failproof: بنشغّل نفس الفحص على النسخة المكسورة');
  const run = sh('bash', ['-lc', `cd ${root} && APP=${APP} SHOTS=/tmp/failproof-shots node scripts/check-local.mjs`], {
    env: { ...process.env, DATABASE_URL: DB_ENV, PGSSLMODE: 'disable' },
  });
  const output = (run.stdout || '') + (run.stderr || '');
  fs.writeFileSync('/tmp/failproof-check.log', output);

  if (run.status === 0) problems.push('الفحص عدّى على النسخة المكسورة: يبقى الفحص مش بيمسك حاجة');

  for (const fault of FAULTS) {
    const caught = output.includes(fault.expect);
    console.log('failproof: ' + (caught ? 'اتمسك' : 'مش اتمسك') + ' — ' + fault.name);
    if (!caught) problems.push('الفحص مامسكش الكسر: ' + fault.name);
  }
} catch (err) {
  problems.push('الإثبات وقع: ' + (err && err.message ? err.message : String(err)));
} finally {
  for (const [file, source] of backups) fs.writeFileSync(file, source);
  stopApp();
  sh('bash', ['-lc', 'sleep 1']);
  sh('bash', ['-lc', `cd ${root} && npm run build > /tmp/rebuild-after-failproof.log 2>&1`]);
  startApp(3100);
}

if (problems.length) {
  console.error('failproof: ' + problems.length + ' مشكلة');
  for (const problem of problems) console.error('  - ' + problem);
  process.exit(1);
}
console.log('failproof: ok — الست كسور اتمسكوا، يعني الفحوص بتمسك الحاجة لما تكسر');
process.exit(0);
