import { NextResponse } from 'next/server';
import { signUp } from '../../../../lib/auth.mjs';

export const runtime = 'nodejs';

export async function POST(request) {
  const form = await request.formData();
  const email = String(form.get('email') || '').trim();
  const password = String(form.get('password') || '');
  const fullName = String(form.get('full_name') || '').trim();
  if (!email || !password || password.length < 8) {
    return new NextResponse(null, { status: 303, headers: { location: '/signup?error=' + encodeURIComponent('لازم بريد صحيح وكلمة سر 8 حروف على الأقل') } });
  }

  const result = await signUp({ email, password, fullName });
  if (result.error) {
    return new NextResponse(null, { status: 303, headers: { location: '/signup?error=' + encodeURIComponent(result.error) } });
  }
  if (result.needsConfirm) {
    return new NextResponse(null, { status: 303, headers: { location: '/login?confirm=1' } });
  }
  return new NextResponse(null, { status: 303, headers: { location: '/' } });
}
