import crypto from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE = 'r0_session';
const SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';

function sign(value) {
  return crypto.createHmac('sha256', SECRET).update(value).digest('base64url');
}

export async function setSession(userId) {
  const value = userId;
  const token = value + '.' + sign(value);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function currentUserId() {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  const [value, sig] = raw.split('.');
  if (!value || !sig) return null;
  const expected = sign(value);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return value;
}
