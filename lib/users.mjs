import crypto from 'node:crypto';
import { query } from './db.mjs';

function hash(password, salt = crypto.randomBytes(16).toString('hex')) {
  const key = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${key}`;
}

function verify(password, stored) {
  const [scheme, salt, key] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(key, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export async function createUser({ email, password, fullName }) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !password || password.length < 8) throw new Error('الإيميل وكلمة سر 8 حروف على الأقل');
  const rows = await query(
    'insert into local_users (email, password_hash) values ($1,$2) returning id',
    [clean, hash(password)]
  );
  const id = rows[0].id;
  await query('insert into profiles (id, full_name) values ($1,$2) on conflict (id) do nothing', [id, fullName || clean]);
  return id;
}

export async function verifyLogin({ email, password }) {
  const clean = String(email || '').trim().toLowerCase();
  const rows = await query('select id, password_hash from local_users where email = $1', [clean]);
  if (!rows.length) return null;
  if (!verify(password, rows[0].password_hash)) return null;
  return rows[0].id;
}
