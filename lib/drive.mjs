// ربط درايف: تخزين اعتماد المستخدم، وقراءة حالة الربط.
import { query } from './db.mjs';

export function driveConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  const redirect = process.env.GOOGLE_REDIRECT_URI || '';
  return { clientId, clientSecret, redirect, configured: !!(clientId && clientSecret && redirect) };
}

export async function driveCredential({ userId }) {
  const rows = await query(
    `select owner_id, scope, connected_at, expires_at from drive_credentials where owner_id = $1::uuid limit 1`,
    [userId]
  );
  return rows[0] || null;
}

export async function saveDriveCredential({ userId, accessToken, refreshToken, scope, expiresAt }) {
  const rows = await query(
    `insert into drive_credentials (owner_id, access_token, refresh_token, scope, expires_at, connected_at)
     values ($1::uuid, $2, $3, $4, $5, now())
     on conflict (owner_id) do update set access_token = excluded.access_token,
       refresh_token = coalesce(excluded.refresh_token, drive_credentials.refresh_token),
       scope = excluded.scope, expires_at = excluded.expires_at, connected_at = now()
     returning owner_id`,
    [userId, accessToken, refreshToken || null, scope || null, expiresAt || null]
  );
  return rows[0] || null;
}
