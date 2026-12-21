// المرحلة التانية من اختبارات القبول: بتشتغل والسيرفر مقفول،
// لأن PGlite بيسمح باتصال واحد بس في نفس الوقت.
import fs from 'node:fs';
import path from 'node:path';

const STORAGE = process.env.STORAGE_DIR || path.join(process.cwd(), 'data', 'storage');
const db = await import('../lib/db.mjs');
const repo = await import('../lib/repo.mjs');
const { deleteObject } = await import('../lib/storage.mjs');
const { query } = db;

const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
};

async function dbDo(fn) {
  // PGlite بيسيب الاتصال يتقطع بعد القفل، فبنعيد المحاولة
  let lastError;
  for (let attempt = 0; attempt < 5; attempt++) {
    let client;
    try {
      client = await db.getClient();
      return await fn();
    } catch (err) {
      lastError = err;
      globalThis.__r0db.clientPromise = null;
      await new Promise((r) => setTimeout(r, 800));
    } finally {
      if (client) await client.close().catch(() => {});
    }
  }
  throw lastError;
}

const state = JSON.parse(fs.readFileSync('/tmp/e2e-state.json', 'utf8'));
const { userId, teamId, subjectId, up100, upScan, upBad, ex100, exScan, exBad, file100 } = state;

const after = await dbDo(async () => {
  const pages = await query('select number, text from pages where source_id = $1 order by number', [up100.sourceId]);
  const chunks = await query('select count(*)::int as n from chunks c join pages p on p.id = c.page_id where p.source_id = $1', [up100.sourceId]);
  const srcRow = (await query('select status, page_count from sources where id = $1', [up100.sourceId]))[0];
  const scanPages = await query('select number, text from pages where source_id = $1 order by number', [upScan.sourceId]);
  const badPages = await query('select count(*)::int as n from pages where source_id = $1', [upBad.sourceId]);
  const badRow = (await query('select status, page_count from sources where id = $1', [upBad.sourceId]))[0];
  return { pages, chunks: chunks[0].n, srcRow, scanPages, badPages: badPages[0].n, badRow };
});

check('100 صف صفحة في القاعدة', after.pages.length === 100, 'rows=' + after.pages.length);
check(
  'أرقام الصفحات 1..100 زي الملف',
  after.pages.every((p, i) => p.number === i + 1),
  after.pages.map((p) => p.number).slice(0, 3).join(',') + '…' + after.pages.map((p) => p.number).slice(-1)
);
const p17 = after.pages.find((p) => p.number === 17) || {};
const p18 = after.pages.find((p) => p.number === 18) || {};
check('نص صفحة 17 صح بالعربي', /PAGE-17-MARKER-OK/.test(p17.text || '') && /ده نص تجريبي للصفحة رقم/.test(p17.text || ''));
check('صفحة 18 مش فيها علامة 17', !/PAGE-17-MARKER-OK/.test(p18.text || ''));
check('chunks اتكتبت للصفحات اللي فيها نص', after.chunks >= 100, 'chunks=' + after.chunks);
check('page_count على المحاضرة = 100', after.srcRow.page_count === 100 && after.srcRow.status === 'extracted');
check(
  'صفحات الممسوح اتخزنت بأرقامها',
  after.scanPages.length === exScan.pageCount && after.scanPages.every((p, i) => p.number === i + 1)
);
check('مفيش صفحة ممسوحة بتدّعي نص', after.scanPages.every((p) => (p.text || '').trim().length === 0));
check('التالف من غير صفحات نص فاضي', after.badPages === 0 && after.badRow.status === 'failed' && after.badRow.page_count === 0);

const lib = await dbDo(async () => {
  const moved = await repo.moveSource({ userId, sourceId: up100.sourceId, scope: 'private' });
  const priv = await repo.listLibrarySources({ userId, teamId, scope: 'private' });
  const teamLib = await repo.listLibrarySources({ userId, teamId, scope: 'team' });
  const copy = await repo.copySource({ userId, teamId, sourceId: up100.sourceId, scope: 'team' });
  const copyPages = await query('select count(*)::int as n from pages where source_id = $1', [copy.id]);
  const delCopy = await repo.deleteSource({ userId, teamId, sourceId: copy.id });
  const delOriginal = await repo.deleteSource({ userId, teamId, sourceId: up100.sourceId });
  const leftPages = await query('select count(*)::int as n from pages where source_id = $1', [up100.sourceId]);
  const leftSource = await query('select count(*)::int as n from sources where id = $1', [up100.sourceId]);
  await query('delete from sources where subject_id = $1', [subjectId]);
  await query('delete from subjects where id = $1', [subjectId]);
  return { moved, priv, teamLib, copy, copyPages: copyPages[0].n, delCopy, delOriginal, leftPages: leftPages[0].n, leftSource: leftSource[0].n };
});

check('النقل للخاصة', lib.moved && lib.moved.scope === 'private');
check('المحاضرة ظاهرة في المكتبة الخاصة', lib.priv.some((row) => row.id === up100.sourceId));
check('ومش ظاهرة في المشتركة', !lib.teamLib.some((row) => row.id === up100.sourceId));
check('النسخة في المشتركة بصفحاتها', lib.copy && lib.copy.scope === 'team' && lib.copyPages === 100, 'pages=' + lib.copyPages);
check('النسخة بتشاور على نفس الملف', lib.copy && lib.copy.storage_path === up100.storagePath);
check('ملف التخزين فاضل بعد حذف النسخة لأن الأصل موجود', lib.delCopy.orphanFile === null && fs.existsSync(file100));
if (lib.delOriginal.orphanFile) await deleteObject(lib.delOriginal.orphanFile);
check('الصفحات اتشالت مع المحاضرة', lib.leftPages === 0 && lib.leftSource === 0);
check('وملف التخزين اتمسح لما مبقاش حد بيشاور عليه', !fs.existsSync(file100));

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} نجحوا (القاعدة والمكتبتين)`);
process.exit(failed.length ? 1 : 0);
