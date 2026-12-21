// مشغّل قاعدة البيانات: PGlite محليًا، وPostgres (Supabase) في الإنتاج.
// كل تفاصيل الاتصال من الإعدادات: DATABASE_URL أو PGLITE_DIR.
//
// مهم: كل استعلام بيخص مستخدم لازم يعدي من asUser. الدالة بتفتح معاملة،
// بتظبط request.jwt.claims، وبتنفذ set local role authenticated،
// فسياسات RLS بتتطبق بنفس الطريقة اللي بتتطبق بيها على Supabase.
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';

const als = new AsyncLocalStorage();

const g = globalThis;
if (!g.__r0db) g.__r0db = { clientPromise: null, lock: Promise.resolve() };

async function init() {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import('pg');
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
      max: Number(process.env.PG_POOL_MAX || 4),
    });
    await pool.query('select 1');
    return {
      driver: 'pg',
      pool,
      query: (text, params) => pool.query(text, params),
      exec: (sql) => pool.query(sql),
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), 'data', 'pg');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  return {
    driver: 'pglite',
    db,
    query: (text, params) => db.query(text, params),
    exec: (sql) => db.exec(sql),
    close: () => db.close(),
  };
}

export async function getClient() {
  if (!g.__r0db.clientPromise) g.__r0db.clientPromise = init();
  return g.__r0db.clientPromise;
}

// القاعدة اسمها Supabase من الهوست بتاعها، مش من وجود DATABASE_URL.
// سوكيت PGlite المحلي بيبعت DATABASE_URL برضه، وكان ده بيخلي الترحيل يتخطى db/local
// ويفشل بـ"schema auth does not exist" على أي حد بيتبع README.
export function isSupabase() {
  if (process.env.PG_MODE === 'supabase') return true;
  if (process.env.PG_MODE === 'local') return false;
  const url = process.env.DATABASE_URL;
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' ? false : /supabase/.test(host);
  } catch {
    return false;
  }
}

// PGlite بيشتغل على اتصال واحد، فالمعاملات بتتصف طابور
function pgliteLock() {
  let release;
  const mine = new Promise((res) => {
    release = res;
  });
  const turn = g.__r0db.lock.then(() => release);
  g.__r0db.lock = g.__r0db.lock.then(() => mine);
  return turn;
}

export async function query(text, params = []) {
  const ctx = als.getStore();
  if (ctx) return ctx.run(text, params);
  if (process.env.RLS_STRICT === '1') {
    throw new Error('استعلام بره سياق مستخدم: لازم يعدي من asUser عشان RLS تتحسب');
  }
  const client = await getClient();
  const res = await client.query(text, params);
  return res.rows;
}

// جوه جلسة مستخدم: بنرجع لدور السيرفر، بننفذ، وبنرجع لدور المستخدم تاني.
// مستخدمة في عدّادات الحصص وسجل الانتقالات بس — الجداول دي مقفولة على المتصفح.
export async function runAsSystem(fn) {
  const ctx = als.getStore();
  if (!ctx) return fn();
  await ctx.run('reset role');
  try {
    return await fn();
  } finally {
    await ctx.run('set local role authenticated');
  }
}

export async function systemQuery(text, params = []) {
  return runAsSystem(() => query(text, params));
}

export function currentUserIdSync() {
  const ctx = als.getStore();
  return ctx ? ctx.userId : null;
}

// بتنفذ دالة بصلاحيات مستخدم معيّن (عشان سياسات RLS تتحسب صح)
export async function asUser(userId, fn) {
  if (!userId) return fn();
  const client = await getClient();
  const claims = JSON.stringify({ sub: userId, role: 'authenticated', aud: 'authenticated' });

  if (client.driver === 'pg') {
    const conn = await client.pool.connect();
    try {
      await conn.query('begin');
      await conn.query("select set_config('request.jwt.claims', $1, true)", [claims]);
      await conn.query('set local role authenticated');
      const run = async (text, params = []) => (await conn.query(text, params)).rows;
      const out = await als.run({ run, userId }, () => fn());
      await conn.query('commit');
      return out;
    } catch (err) {
      try {
        await conn.query('rollback');
      } catch {}
      throw err;
    } finally {
      conn.release();
    }
  }

  const release = await pgliteLock();
  try {
    await client.exec('begin');
    await client.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await client.exec('set local role authenticated');
    const run = async (text, params = []) => (await client.query(text, params)).rows;
    const out = await als.run({ run, userId }, () => fn());
    await client.exec('commit');
    return out;
  } catch (err) {
    try {
      await client.exec('rollback');
    } catch {}
    throw err;
  } finally {
    release();
  }
}
