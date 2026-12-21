import { NextResponse } from 'next/server';
import { signInGuest } from '../../../../lib/auth.mjs';
import { purgeExpiredGuests } from '../../../../lib/account.mjs';

export const runtime = 'nodejs';

export async function POST() {
  // أول ما حد يدخل كضيف بننضّف الضيوف اللي مدتهم خلصت.
  await purgeExpiredGuests().catch(() => 0);
  const result = await signInGuest({});
  if (result.error) {
    const params = new URLSearchParams({ error: 'guest' });
    return new NextResponse(null, { status: 303, headers: { location: '/login?' + params.toString() } });
  }
  return new NextResponse(null, { status: 303, headers: { location: '/?guest=1' } });
}
