import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { signInWithPasskey } from '../../../../lib/passkeys.mjs';

export const runtime = 'nodejs';

export async function POST(request) {
  const jar = await cookies();
  const challenge = jar.get('pk_challenge')?.value;
  if (!challenge) return NextResponse.json({ error: 'الطلب قديم. جرّب تاني.' }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (!body || !body.response) return NextResponse.json({ error: 'طلب غير مكتمل' }, { status: 400 });

  const result = await signInWithPasskey({ response: body.response, challenge }).catch((err) => ({
    ok: false,
    reason: String(err.message || err),
  }));

  jar.delete('pk_challenge');
  if (!result.ok) {
    const message =
      result.reason === 'unknown-credential'
        ? 'المفتاح ده مش مسجل على التطبيق.'
        : 'الدخول بالمفتاح ماحصلش: ' + result.reason;
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
