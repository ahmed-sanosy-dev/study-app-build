import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const ALLOWED = new Set(['light', 'dark', 'system']);

export async function POST(request) {
  const form = await request.formData();
  const wanted = String(form.get('theme') || 'system');
  const theme = ALLOWED.has(wanted) ? wanted : 'system';
  const back = String(form.get('next') || '/settings');
  const jar = await cookies();
  if (theme === 'system') {
    jar.delete('theme');
  } else {
    jar.set('theme', theme, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  }

  return new NextResponse(null, { status: 303, headers: { location: back.startsWith('/') ? back : '/settings' } });
}
