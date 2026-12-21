// مفاتيح الـAPI: بنخزن هاش بس، والمفتاح الخام بيظهر مرة واحدة.
import crypto from 'node:crypto';
import { query } from './db.mjs';

export function hashKey(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

export async function createApiKey({ userId, name = 'مفتاحي' }) {
  const raw = 'sk_live_' + crypto.randomBytes(24).toString('hex');
  const rows = await query(
    `insert into api_keys (owner_id, name, key_hash, key_prefix) values ($1::uuid, $2, $3, $4) returning id, name, key_prefix, created_at`,
    [userId, String(name || 'مفتاحي').trim(), hashKey(raw), raw.slice(0, 12)]
  );
  return { raw, key: rows[0] };
}

export async function listApiKeys({ userId }) {
  return query(
    `select id, name, key_prefix, created_at, last_used_at, revoked_at
       from api_keys where owner_id = $1::uuid order by created_at desc`,
    [userId]
  );
}

export async function revokeApiKey({ userId, keyId }) {
  const rows = await query(
    `update api_keys set revoked_at = now() where id = $1::uuid and owner_id = $2::uuid and revoked_at is null returning id`,
    [keyId, userId]
  );
  return rows[0] || null;
}

export async function userForKey(raw) {
  if (!raw || !String(raw).startsWith('sk_live_')) return null;
  const rows = await query(
    `select owner_id from api_keys where key_hash = $1 and revoked_at is null limit 1`,
    [hashKey(raw)]
  );
  if (!rows[0]) return null;
  await query('update api_keys set last_used_at = now() where key_hash = $1', [hashKey(raw)]);
  return rows[0].owner_id;
}
