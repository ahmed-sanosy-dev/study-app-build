import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { exportLectureDoc } from '../../../../lib/drive-export.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const sourceId = String(body.sourceId || '');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'المحاضرة مش محددة' }, { status: 400 });
  const out = await withUser(async (user) => ({
    status: 200,
    body: await exportLectureDoc({ sourceId, userId: user.id }),
  }));
  return NextResponse.json(out.body, { status: out.status });
}
