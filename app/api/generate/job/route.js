// شغل التوليد اللي اتحول للخلفية: بينادي عليه العميل مرة ورا مرة لحد ما يخلص.
// كل نداء بيعالج مهمة واحدة، فالطلب ما يعديش سقف الوقت.
import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { runQueuedJob } from '../../../../lib/generate.mjs';
import { keysFromEnv } from '../../../../lib/models/chain.mjs';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const sourceId = body?.sourceId ? String(body.sourceId) : null;
  const result = await withUser(() => runQueuedJob({ sourceId, keys: keysFromEnv() }));
  if (result === null) return NextResponse.json({ ok: false, error: 'مش مسجل دخول' }, { status: 401 });
  return NextResponse.json(result);
}
