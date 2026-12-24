// تنفيذ تحديثات قاعدة الإنتاج بأمان: باك أب أولًا، وبعدها transaction واحدة.
//   node scripts/apply-prod-migrations.mjs --check   (فحص بدون أي تعديل)
//   node scripts/apply-prod-migrations.mjs --apply   (باك أب + تنفيذ)
// الاتصال من DATABASE_URL، ومابيتطبعش في أي مخرجات.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';

const run = promisify(execFile);
const mode = process.argv.includes('--apply') ? 'apply' : 'check';
const url = process.env.DATABASE_URL || process.env.PROD_DATABASE_URL || '';
if (!url) {
  console.error('مفيش DATABASE_URL. مش هنعمل حاجة.');
  process.exit(2);
}

// 0020 مستثنى عن قصد: هو مرايا لسكيما الإنتاج وفيه إسقاط عمود وتعديل بيانات.
const ALLOWED = ['0021_prod_features.sql', '0022_attempt_source.sql'];
const MIGRATIONS_DIR = path.join(process.cwd(), 'db', 'migrations');
const BACKUP_DIR = path.join(process.cwd(), '.backups');

// SSL مع قواعد الإنتاج (Supabase محتاجها)، وبيتقفل لما PGSSLMODE=disable
// زي قاعدة الاختبار المحلية.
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

async function main() {
  await client.connect();
  const db = await client.query('select current_database() as d, current_user as u');
  console.log(JSON.stringify({ mode, database: db.rows[0].d, user: db.rows[0].u }));

  const before = {
    attempts: await columns('attempts'),
    study_sessions: await columns('study_sessions'),
    plan_items: await columns('plan_items'),
    profiles: await columns('profiles'),
  };
  const missing = {
    'attempts.source': !before.attempts.includes('source'),
    'study_sessions.exam_id': !before.study_sessions.includes('exam_id'),
    'profiles.is_guest': !before.profiles.includes('is_guest'),
    'plan_items.page_from': !before.plan_items.includes('page_from'),
  };
  console.log(JSON.stringify({ missing }));

  if (mode === 'check') {
    await client.end();
    return;
  }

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
