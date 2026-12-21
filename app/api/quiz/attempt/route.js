// محاولة الكويز: قراءة آخر محاولة، وحفظ محاولة جديدة (بتتحدّث مكانها).
import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { readAttempt, saveAttempt } from '../../../../lib/progress.mjs';
import { normalizeLevel } from '../../../../lib/models/prompt.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const url = new URL(request.url);
  const sourceId = url.searchParams.get('sourceId');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'مفيش محاضرة' }, { status: 400 });
  const level = normalizeLevel(url.searchParams.get('level'));
  const out = await withUser((user) => readAttempt({ sourceId, level, userId: user.id }));
  if (out === null) return NextResponse.json({ ok: false, error: 'مش مسجل دخول' }, { status: 401 });
  return NextResponse.json(out);
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const sourceId = body?.sourceId ? String(body.sourceId) : null;
  if (!sourceId) return NextResponse.json({ ok: false, error: 'مفيش محاضرة' }, { status: 400 });
  const level = normalizeLevel(body?.level);
  const answers = body?.answers && typeof body.answers === 'object' ? body.answers : {};
  const out = await withUser((user) => saveAttempt({ sourceId, level, answers, userId: user.id }));
  if (out === null) return NextResponse.json({ ok: false, error: 'مش مسجل دخول' }, { status: 401 });
  return NextResponse.json(out);
}
