// تنفيذ تحديثات قاعدة الإنتاج بأمان: باك أب أولًا، وبعدها transaction واحدة.
//   node scripts/apply-prod-migrations.mjs --check                  (فحص للقراءة فقط)
//   node scripts/apply-prod-migrations.mjs --apply                  (باك أب + تنفيذ)
//   node scripts/apply-prod-migrations.mjs --check --url-file /x    (الاتصال من ملف، مش من سطر الأوامر)
// قيمة الاتصال مابتتطبعش في أي مخرجات.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';

const run = promisify(execFile);
const mode = process.argv.includes('--apply') ? 'apply' : 'check';

const urlFlagIndex = process.argv.indexOf('--url-file');
let url = process.env.DATABASE_URL || process.env.PROD_DATABASE_URL || '';
if (urlFlagIndex !== -1 && process.argv[urlFlagIndex + 1]) {
  try {
    url = (await fs.readFile(process.argv[urlFlagIndex + 1], 'utf8')).trim();
  } catch {
    console.error('ملف الاتصال مش مقروء.');
    process.exit(2);
  }
}
if (!url) {
  console.error('مفيش DATABASE_URL (ولا --url-file). مش هنعمل حاجة.');
  process.exit(2);
}

// 0020 مستثنى عن قصد: هو مرايا لسكيما الإنتاج وفيه إسقاط عمود وتعديل بيانات.
const ALLOWED = ['0021_prod_features.sql', '0022_attempt_source.sql'];
const MIGRATIONS_DIR = path.join(process.cwd(), 'db', 'migrations');
const BACKUP_DIR = path.join(process.cwd(), '.backups');

// SSL مع قواعد الإنتاج (Supabase محتاجها)، وبيتقفل لما PGSSLMODE=disable.
const sslMode = String(process.env.PGSSLMODE || '').toLowerCase();
const ssl = sslMode === 'disable' ? false : { rejectUnauthorized: false };
const client = new pg.Client({ connectionString: url, ssl });

async function columns(table) {
  const { rows } = await client.query(
    `select column_name from information_schema.columns where table_schema='public' and table_name=$1 order by column_name`,
    [table],
  );
  return rows.map((r) => r.column_name);
}

async function tableExists(table) {
  const { rows } = await client.query(
    `select 1 from information_schema.tables where table_schema='public' and table_name=$1`,
    [table],
  );
  return rows.length > 0;
}

async function count(table) {
  try {
    const { rows } = await client.query(`select count(*)::int as n from public.${table}`);
    return rows[0].n;
  } catch {
    return null;
  }
}

// الفحص: قراءة فقط. بيقول إيه اللي هيتغير، وإيه اللي محتاج انتباه، قبل أي تنفيذ.
async function check() {
  const db = await client.query('select current_database() as d, current_user as u, version() as v');
  const info = {
    mode: 'check',
    database: db.rows[0].d,
    user: db.rows[0].u,
    server: String(db.rows[0].v).split(' ').slice(0, 2).join(' '),
  };

  const cols = {
    profiles: await columns('profiles'),
    plan_items: await columns('plan_items'),
    attempts: await columns('attempts'),
    study_sessions: await columns('study_sessions'),
    sources: await columns('sources'),
  };
  const tables = {
    profiles: await tableExists('profiles'),
    plan_items: await tableExists('plan_items'),
    attempts: await tableExists('attempts'),
    study_sessions: await tableExists('study_sessions'),
    sources: await tableExists('sources'),
    artifacts: await tableExists('artifacts'),
  };

  // الجمل اللي هتتنفذ فعلًا: كل حاجة `if not exists`، فبنقيس اللي ناقص.
  const pending = {
    '0021.profiles.is_guest': !cols.profiles.includes('is_guest'),
    '0021.profiles.deleted_at': !cols.profiles.includes('deleted_at'),
    '0021.plan_items.page_from': !cols.plan_items.includes('page_from'),
    '0021.plan_items.kind': !cols.plan_items.includes('kind'),
    '0022.attempts.source': !cols.attempts.includes('source'),
    '0022.study_sessions.exam_id': !cols.study_sessions.includes('exam_id'),
  };

  // التعبئة اللي بتلمس صفوف موجودة (0021 بتملّي page_from/page_to من عمود activity).
  // التعبئة بتحصل بس لو العمود القديم والأعمدة الجديدة موجودين.
  const hasActivity = cols.plan_items.includes('activity');
  const hasPageFrom = cols.plan_items.includes('page_from');
  let backfill = { columnActivity: hasActivity, rowsToFill: 0 };
  if (hasActivity && hasPageFrom) {
    try {
      const r = await client.query(
        `select count(*)::int as n from public.plan_items
          where (page_from is null or page_to is null) and activity ~ '[0-9]'`,
      );
      backfill.rowsToFill = r.rows[0].n;
    } catch {
      backfill.rowsToFill = null;
    }
  }

  // 0022 بتضيف عمود بـNOT NULL DEFAULT: الصفوف القديمة بتاخد القيمة الافتراضية.
  const attemptsRows = tables.attempts ? await count('attempts') : null;

  const applied = await client.query(
    `select name from schema_migrations where name like '0021%' or name like '0022%' order by name`,
  ).catch(() => ({ rows: [] }));

  let pgDump = true;
  try {
    await run('pg_dump', ['--version']);
  } catch {
    pgDump = false;
  }

  const willApply = Object.entries(pending)
    .filter(([, missing]) => missing)
    .map(([key]) => key.split('.').slice(0, 1)[0]);

  return {
    ...info,
    tables,
    pendingColumns: Object.fromEntries(Object.entries(pending).map(([k, v]) => [k, v ? 'هيتضاف' : 'موجود'])),
    wouldApplyFiles: [...new Set(willApply)],
    schemaMigrations: applied.rows.map((r) => r.name),
    dataTouches: {
      planItemsBackfill: backfill,
      attemptsRowsGainingDefault: attemptsRows,
    },
    backup: { pgDumpAvailable: pgDump, mode: pgDump ? 'pg_dump' : 'logical-json' },
    risk: backfill.rowsToFill > 0 ? 'بيانات هتتكتب في صفوف موجودة (تعبئة أعمدة فاضية)' : 'إضافي بالكامل',
  };
}

async function main() {
  await client.connect();
  if (mode === 'check') {
    const result = await check();
    console.log(JSON.stringify(result, null, 2));
    await client.end();
    return;
  }

  const db = await client.query('select current_database() as d, current_user as u');
  console.log(JSON.stringify({ mode, database: db.rows[0].d, user: db.rows[0].u }));

  const before = {
    attempts: await columns('attempts'),
    study_sessions: await columns('study_sessions'),
    plan_items: await columns('plan_items'),
    profiles: await columns('profiles'),
  };
  console.log(
    JSON.stringify({
      missing: {
        'attempts.source': !before.attempts.includes('source'),
        'study_sessions.exam_id': !before.study_sessions.includes('exam_id'),
        'profiles.is_guest': !before.profiles.includes('is_guest'),
        'plan_items.page_from': !before.plan_items.includes('page_from'),
      },
    }),
  );

  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let backup = '';
  let backupMode = '';
  try {
    backup = path.join(BACKUP_DIR, `prod-${stamp}.dump`);
    await run('pg_dump', ['--no-owner', '--no-privileges', '-Fc', '-f', backup, url], { maxBuffer: 1024 * 1024 * 64 });
    const stat = await fs.stat(backup);
    // قاعدة فاضية بيدي باك أب صغير بطبيعته؛ الحد الأدنى بيمسك الملف الفاضي مش الصغير.
    if (stat.size < 200) throw new Error('ملف الباك أب فاضي — وقفنا.');
    backupMode = 'pg_dump';
    console.log(JSON.stringify({ backup, bytes: stat.size, backupMode }));
  } catch (err) {
    if (!/ENOENT/.test(String(err.code || err.message))) throw err;
    // مفيش pg_dump على السيرفر: نسخة منطقية للجداول اللي الترحيل بيلمسها.
    backup = path.join(BACKUP_DIR, `logical-${stamp}.json`);
    const tables = ['profiles', 'plan_items', 'attempts', 'study_sessions', 'sources', 'artifacts'];
    const snapshot = {};
    for (const table of tables) {
      const { rows } = await client.query(`select coalesce(json_agg(t), '[]'::json) as data from public.${table} t`);
      snapshot[table] = rows[0]?.data ?? [];
    }
    await fs.writeFile(backup, JSON.stringify(snapshot));
    const stat = await fs.stat(backup);
    backupMode = 'logical-json';
    console.log(JSON.stringify({ backup, bytes: stat.size, backupMode }));
  }

  const applied = [];
  try {
    await client.query('begin');
    for (const file of ALLOWED) {
      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query(sql);
      applied.push(file);
      console.log(JSON.stringify({ applied: file }));
    }
    // خطاف اختبار: بيفشّل الجملة الأخيرة عمدًا عشان نتأكد إن الـrollback بيشتغل فعلًا.
    if (process.env.PROD_APPLY_FORCE_FAIL === '1') {
      await client.query('select 1/0 as forced_failure');
    }
    await client.query('commit');
  } catch (err) {
    await client.query('rollback');
    console.error(JSON.stringify({ failed: true, rolledBack: true, error: String(err.message || err).slice(0, 300) }));
    await client.end();
    process.exit(1);
  }

  const after = {
    attempts: await columns('attempts'),
    study_sessions: await columns('study_sessions'),
    plan_items: await columns('plan_items'),
    profiles: await columns('profiles'),
  };
  console.log(
    JSON.stringify({
      result: 'ok',
      applied,
      verified: {
        'attempts.source': after.attempts.includes('source'),
        'study_sessions.exam_id': after.study_sessions.includes('exam_id'),
        'profiles.is_guest': after.profiles.includes('is_guest'),
        'plan_items.page_from': after.plan_items.includes('page_from'),
      },
      backup,
      backupMode,
    }),
  );
  await client.end();
}

main().catch(async (err) => {
  console.error(JSON.stringify({ error: String(err.message || err).slice(0, 300) }));
  try {
    await client.end();
  } catch {}
  process.exit(1);
});
