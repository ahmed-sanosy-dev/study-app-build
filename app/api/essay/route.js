import { NextResponse } from 'next/server';
import { withUser } from '../../../lib/auth.mjs';
import { myTeam, getSource } from '../../../lib/repo.mjs';
import { readEssays, generateEssays } from '../../../lib/essay.mjs';
import { keysFromRequest } from '../../../lib/models/chain.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// القراءة: الأسئلة المخزنة، من غير مفتاح.
export async function GET(request) {
  const sourceId = new URL(request.url).searchParams.get('sourceId');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'المحاضرة مش محددة' }, { status: 400 });
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const source = await getSource({ teamId: team.id, sourceId, userId: user.id });
    if (!source) return { status: 404, body: { ok: false, error: 'المحاضرة مش موجودة' } };
    const stored = await readEssays({ sourceId });
    return { status: 200, body: { ok: true, ...stored } };
  });
  return NextResponse.json(out.body, { status: out.status });
}

// التوليد: محتاج مفتاح. من غير مفتاح بنقول للمستخدم يضيفه بدل ما نفشل بصمت.
export async function POST(request) {
  // المفتاح من هيدر الطلب (بتاع المستخدم) والـenv بديل.
  const keys = keysFromRequest(request);
  if (!keys.gemini && !keys.groq) {
    return NextResponse.json({ ok: false, code: 'no-key' }, { status: 200 });
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const sourceId = String(body.sourceId || '');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'المحاضرة مش محددة' }, { status: 400 });
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const source = await getSource({ teamId: team.id, sourceId, userId: user.id });
    if (!source) return { status: 404, body: { ok: false, error: 'المحاضرة مش موجودة' } };
    const result = await generateEssays({ sourceId, ownerId: user.id, keys, level: body.level || 'standard' });
    return { status: 200, body: result };
  });
  return NextResponse.json(out.body, { status: out.status });
}
