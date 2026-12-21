import { NextResponse } from 'next/server';
import { withUser } from '../../../../../lib/auth.mjs';
import { driveConfig } from '../../../../../lib/drive.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const config = driveConfig();
  const back = new URL('/drive', request.url);
  if (!config.configured) {
    back.searchParams.set(
      'error',
      'الربط مش متظبط: GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET و GOOGLE_REDIRECT_URI مش موجودين على السيرفر.'
    );
    return NextResponse.redirect(back);
  }
  const user = await withUser(async (u) => u);
  if (!user) return NextResponse.redirect(new URL('/login', request.url));

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirect);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'https://www.googleapis.com/auth/drive.readonly');
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', user.id);
  return NextResponse.redirect(url);
}
