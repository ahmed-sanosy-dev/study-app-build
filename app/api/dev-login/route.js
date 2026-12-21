// مسار تطوير بس: بيثبت إن الدخول شغال من غير فورم، ومقفول في الإنتاج.
import { NextResponse } from 'next/server';
import { verifyLogin } from '../../../lib/users.mjs';
import { setSession } from '../../../lib/session.mjs';

export async function POST(request) {
  if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'مقفول' }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  const userId = await verifyLogin({ email: body.email, password: body.password });
  if (!userId) return NextResponse.json({ ok: false, error: 'بيانات غلط' }, { status: 401 });
  await setSession(userId);
  return NextResponse.json({ ok: true, userId });
}
