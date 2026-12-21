import { NextResponse } from 'next/server';
import { signIn } from '../../../../lib/auth.mjs';

export const runtime = 'nodejs';

export async function POST(request) {
  const form = await request.formData();
  const email = String(form.get('email') || '').trim();
  const password = String(form.get('password') || '');
  const result = await signIn({ email, password });
  if (result.error) {
    const params = new URLSearchParams({ error: '1' });
    if (email) params.set('email', email);
    return new NextResponse(null, { status: 303, headers: { location: '/login?' + params.toString() } });
  }
  return new NextResponse(null, { status: 303, headers: { location: '/' } });
}
