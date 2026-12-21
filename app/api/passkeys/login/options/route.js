import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { authenticationOptions } from '../../../../../lib/passkeys.mjs';

export const runtime = 'nodejs';

export async function POST() {
  const options = await authenticationOptions();
  const jar = await cookies();
  jar.set('pk_challenge', options.challenge, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 300,
  });
  return NextResponse.json(options);
}
