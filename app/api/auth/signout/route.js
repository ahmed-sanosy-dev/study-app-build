import { NextResponse } from 'next/server';
import { signOutUser } from '../../../../lib/auth.mjs';

export const runtime = 'nodejs';

export async function POST(request) {
  await signOutUser();
  return new NextResponse(null, { status: 303, headers: { location: '/login' } });
}
