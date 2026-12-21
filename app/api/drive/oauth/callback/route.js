import { NextResponse } from 'next/server';
import { driveConfig, saveDriveCredential } from '../../../../../lib/drive.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const back = new URL('/drive', request.url);
  const config = driveConfig();

  if (url.searchParams.get('error')) {
    back.searchParams.set('error', 'موافقة جوجل اتلغت. مفيش حاجة اتغيرت.');
    return NextResponse.redirect(back);
  }
  if (!config.configured || !code || !state) {
    back.searchParams.set('error', 'الرجوع من جوجل ناقص بيانات. ابدأ الربط تاني.');
    return NextResponse.redirect(back);
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirect,
      grant_type: 'authorization_code',
    }),
  });
  const token = await res.json().catch(() => ({}));
  if (!res.ok || !token.refresh_token) {
    back.searchParams.set('error', 'جوجل مرجّعتش توكن صالح. جرّب الربط تاني.');
    return NextResponse.redirect(back);
  }
  const expiresAt = token.expires_in ? new Date(Date.now() + token.expires_in * 1000).toISOString() : null;
  await saveDriveCredential({
    userId: state,
    accessToken: token.access_token || null,
    refreshToken: token.refresh_token,
    scope: token.scope || null,
    expiresAt,
  });
  back.searchParams.set('connected', '1');
  return NextResponse.redirect(back);
}
