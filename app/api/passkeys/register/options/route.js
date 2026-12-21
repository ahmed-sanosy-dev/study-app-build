import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getUser } from '../../../../../lib/auth.mjs';
import { registrationOptions } from '../../../../../lib/passkeys.mjs';

export const runtime = 'nodejs';

export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'لازم تدخل الأول' }, { status: 401 });
  const options = await registrationOptions({ userId: user.id, userName: user.email || 'student' });
  const jar = await cookies();
  jar.set('pk_challenge', options.challenge, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 300,
  });
  return NextResponse.json(options);
}
