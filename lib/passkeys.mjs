// مفاتيح الدخول: تسجيل مفتاح على الجهاز، ودخول بيه من غير كلمة سر.
// السيرفر بيحتفظ بالمفتاح العام بس؛ المفتاح الخاص بيفضل على جهاز الطالب.
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { query } from './db.mjs';
import { setSession } from './session.mjs';
import { bootstrapUser } from './bootstrap.mjs';

const RP_NAME = 'ذاكر';

export function relyingParty() {
  const rpID = process.env.PASSKEY_RP_ID || 'localhost';
  const origin = process.env.PASSKEY_ORIGIN || `http://${rpID}:3100`;
  return { rpID, origin };
}

export async function listPasskeys({ userId }) {
  return query(
    `select id, credential_id, label, created_at, last_used_at from passkeys
      where user_id = $1::uuid order by created_at desc limit 20`,
    [userId]
  );
}

export async function registrationOptions({ userId, userName }) {
  const { rpID } = relyingParty();
  const existing = await query('select credential_id, transports from passkeys where user_id = $1::uuid', [userId]);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userID: new TextEncoder().encode(userId),
    userName: userName || 'student',
    userDisplayName: userName || 'student',
    attestationType: 'none',
    excludeCredentials: existing.map((c) => ({
      id: c.credential_id,
      transports: c.transports ? c.transports.split(',') : undefined,
    })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
  });
  return options;
}

export async function saveRegistration({ userId, response, challenge, label = 'جهاز' }) {
  const { origin, rpID } = relyingParty();
  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
  });
  if (!verification.verified || !verification.registrationInfo) {
    return { ok: false, reason: 'verification-failed' };
  }
  const { credential } = verification.registrationInfo;
  await query(
    `insert into passkeys (user_id, credential_id, public_key, counter, transports, label)
     values ($1::uuid, $2, $3, $4, $5, $6)
     on conflict (credential_id) do update set user_id = excluded.user_id, public_key = excluded.public_key`,
    [
      userId,
      credential.id,
      Buffer.from(credential.publicKey).toString('base64'),
      credential.counter || 0,
      (credential.transports || []).join(','),
      String(label || '').slice(0, 40) || 'جهاز',
    ]
  );
  return { ok: true };
}

export async function authenticationOptions() {
  const { rpID } = relyingParty();
  return generateAuthenticationOptions({ rpID, userVerification: 'preferred', allowCredentials: [] });
}

export async function signInWithPasskey({ response, challenge }) {
  const { origin, rpID } = relyingParty();
  const rows = await query('select user_id, credential_id, public_key, counter, transports from passkeys where credential_id = $1', [
    response.id,
  ]);
  const stored = rows[0];
  if (!stored) return { ok: false, reason: 'unknown-credential' };

  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: stored.credential_id,
      publicKey: new Uint8Array(Buffer.from(stored.public_key, 'base64')),
      counter: stored.counter,
      transports: stored.transports ? stored.transports.split(',') : undefined,
    },
  });
  if (!verification.verified) return { ok: false, reason: 'verification-failed' };

  await query('update passkeys set counter = $2, last_used_at = now() where credential_id = $1', [
    stored.credential_id,
    verification.authenticationInfo.newCounter,
  ]);
  await setSession(stored.user_id);
  await bootstrapUser({ userId: stored.user_id });
  return { ok: true, userId: stored.user_id };
}

export async function deletePasskey({ userId, id }) {
  const rows = await query('delete from passkeys where id = $1::uuid and user_id = $2::uuid returning id', [id, userId]);
  return rows[0] || null;
}
