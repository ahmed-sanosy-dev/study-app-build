import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getUser } from '../../../../lib/auth.mjs';
import { saveRegistration } from '../../../../lib/passkeys.mjs';

export const runtime = 'nodejs';

export async function POST(request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'لازم تدخل الأول' }, { status: 401 });

  const jar = await cookies();
  const challenge = jar.get('pk_challenge')?.value;
  if (!challenge) return NextResponse.json({ error: 'الطلب قديم. جرّب تاني.' }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (!body || !body.response) return NextResponse.json({ error: 'طلب غير مكتمل' }, { status: 400 });

  const result = await saveRegistration({
    userId: user.id,
    response: body.response,
    challenge,
    label: body.label,
  }).catch((err) => ({ ok: false, reason: String(err.message || err) }));

  jar.delete('pk_challenge');
  if (!result.ok) return NextResponse.json({ error: 'المفتاح ماتسجلش: ' + result.reason }, { status: 400 });
  return NextResponse.json({ ok: true });
}
