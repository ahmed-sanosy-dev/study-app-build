// اختبار حقيقي لسكربت تنفيذ الإنتاج على قاعدة مؤقتة: المسار الناجح، ومسار الفشل،
// وإن الاتصال الغلط مايعملش حاجة. بيتشغّل على Postgres الحقيقي في الـCI.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const run = promisify(execFile);
const base = process.env.DATABASE_URL || '';
const report = { steps: [], ok: false };

if (!base) {
  console.log(JSON.stringify({ ok: false, error: 'no DATABASE_URL' }));
  process.exit(2);
}

const scratchName = 'applytest_' + Date.now().toString(36);

async function admin(sql) {
  const client = new pg.Client({ connectionString: base });
  await client.connect();
  try {
    return await client.query(sql);
  } finally {
    await client.end();
  }
}

function urlFor(dbName) {
  const u = new URL(base);
  u.pathname = '/' + dbName;
  return u.toString();
}

async function columns(url, table) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query(
      `select column_name from information_schema.columns where table_schema='public' and table_name=$1`,
      [table],
    );
    return rows.map((r) => r.column_name);
  } finally {
    await client.end();
  }
}

async function checkScript(url) {
  try {
    const { stdout } = await run('node', ['scripts/apply-prod-migrations.mjs', '--check'], {
      env: { ...process.env, DATABASE_URL: url },
      maxBuffer: 1024 * 1024 * 16,
    });
    return { code: 0, json: JSON.parse(stdout) };
  } catch (err) {
    return { code: err.code ?? 1, json: null, out: String(err.stdout || '') + String(err.stderr || '') };
  }
}

async function applyScript(url, extraEnv = {}) {
  try {
    const { stdout, stderr } = await run('node', ['scripts/apply-prod-migrations.mjs', '--apply'], {
      env: { ...process.env, DATABASE_URL: url, ...extraEnv },
      maxBuffer: 1024 * 1024 * 32,
    });
    return { code: 0, out: stdout + stderr };
  } catch (err) {
    return { code: err.code ?? 1, out: String(err.stdout || '') + String(err.stderr || '') };
  }
}

async function main() {
  await admin(`create database ${scratchName}`);
  const scratch = urlFor(scratchName);
  // القاعدة المؤقتة بتتبني بمشغّل الترحيلات نفسه (بيعمل سكيما auth كمان)،
  // وبعدها بنرجّعها لحالة الإنتاج قبل 0021/0022: الأعمدة دي مش موجودة.
  try {
    await run('node', ['scripts/migrate.mjs'], {
      env: { ...process.env, DATABASE_URL: scratch },
      maxBuffer: 1024 * 1024 * 32,
    });
  } catch (err) {
    report.steps.push({ step: 'base-schema', error: String(err.message || err).slice(0, 200) });
    console.log(JSON.stringify(report));
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: scratch });
  await client.connect();
  await client.query(`
    alter table public.profiles drop column if exists is_guest;
    alter table public.profiles drop column if exists guest_expires_at;
    alter table public.profiles drop column if exists deleted_at;
    alter table public.attempts drop column if exists source;
    alter table public.study_sessions drop column if exists exam_id;
    alter table public.plan_items drop column if exists page_from;
    alter table public.plan_items drop column if exists page_to;
    alter table public.plan_items drop column if exists kind;
    drop table if exists public.deleted_accounts;
    drop table if exists public.passkeys;
  `);
  await client.end();
  report.steps.push({ step: 'base-schema', mode: 'migrate.mjs + pre-0021 state' });

  const before = {
    profiles: await columns(scratch, 'profiles'),
    attempts: await columns(scratch, 'attempts'),
  };
  report.steps.push({
    step: 'before',
    is_guest: before.profiles.includes('is_guest'),
    source: before.attempts.includes('source'),
  });

  // ٠) الفحص قبل أي تنفيذ
  const checkBefore = await checkScript(scratch);
  const checkBeforeOk =
    checkBefore.code === 0 &&
    Array.isArray(checkBefore.json?.wouldApplyFiles) &&
    checkBefore.json.wouldApplyFiles.includes('0021') &&
    checkBefore.json.wouldApplyFiles.includes('0022') &&
    checkBefore.json?.dataTouches?.planItemsBackfill?.rowsToFill === 0;
  report.steps.push({
    step: 'check-before',
    exit: checkBefore.code,
    detail: checkBefore.code === 0 ? undefined : String(checkBefore.out || '').slice(-500),
    wouldApplyFiles: checkBefore.json?.wouldApplyFiles,
    risk: checkBefore.json?.risk,
    ok: checkBeforeOk,
  });

  // ١) مسار الفشل: لازم rollback والأعمدة تفضل زي ما هي
  const failed = await applyScript(scratch, { PROD_APPLY_FORCE_FAIL: '1' });
  const afterFail = {
    profiles: await columns(scratch, 'profiles'),
    attempts: await columns(scratch, 'attempts'),
  };
  const rolledBack = !afterFail.profiles.includes('is_guest') && !afterFail.attempts.includes('source');
  report.steps.push({
    step: 'forced-failure',
    exit: failed.code,
    rolledBack,
    sawRollbackFlag: /"rolledBack":true/.test(failed.out),
    columnsUnchanged: rolledBack,
  });

  // ٢) مسار النجاح
  const okRun = await applyScript(scratch);
  const afterOk = {
    profiles: await columns(scratch, 'profiles'),
    attempts: await columns(scratch, 'attempts'),
  };
  const applied = afterOk.profiles.includes('is_guest') && afterOk.attempts.includes('source');
  report.steps.push({
    step: 'success',
    exit: okRun.code,
    applied,
    hasBackup: /"backup":"/.test(okRun.out),
    detail: okRun.code === 0 ? undefined : okRun.out.slice(-400),
  });

  // ٣) اتصال غلط: لازم يقع من غير ما يلمس حاجة
  const badUrl = urlFor('db_that_does_not_exist_' + Date.now());
  const bad = await applyScript(badUrl);
  report.steps.push({ step: 'bad-connection', exit: bad.code, failedCleanly: bad.code !== 0 });

  // ٤) الفحص بعد التنفيذ: مفيش حاجة متبقية
  const checkAfter = await checkScript(scratch);
  const checkAfterOk =
    checkAfter.code === 0 &&
    Array.isArray(checkAfter.json?.wouldApplyFiles) &&
    checkAfter.json.wouldApplyFiles.length === 0;
  report.steps.push({ step: 'check-after', exit: checkAfter.code, wouldApplyFiles: checkAfter.json?.wouldApplyFiles, ok: checkAfterOk });

  report.ok =
    rolledBack &&
    failed.code !== 0 &&
    okRun.code === 0 &&
    applied &&
    bad.code !== 0 &&
    checkBeforeOk &&
    checkAfterOk;

  // النتيجة تتطبع قبل التنظيف: فشل التنظيف مش سبب لضياع الدليل.
  console.log(JSON.stringify(report));

  try {
    await admin(`drop database if exists ${scratchName} with (force)`);
  } catch (err) {
    console.error('[cleanup] ' + String(err.message || err).slice(0, 120));
  }
  process.exit(report.ok ? 0 : 1);
}

// قاعدة مؤقتة بتتقفل بقوة، وساعات الاتصال بيتقطع من تحت pg — منسيبها توقع العملية.
process.on('uncaughtException', (err) => {
  console.error('[uncaught] ' + String(err.message || err).slice(0, 120));
  process.exit(report.ok ? 0 : 1);
});

main().catch(async (err) => {
  console.log(JSON.stringify({ ok: false, error: String(err.message || err).slice(0, 300), steps: report.steps }));
  try {
    await admin(`drop database if exists ${scratchName} with (force)`);
  } catch {}
  process.exit(1);
});
