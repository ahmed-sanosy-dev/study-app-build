import { NextResponse } from 'next/server';
import { withUser } from '../../../lib/auth.mjs';
import { myTeam, getSource } from '../../../lib/repo.mjs';
import { readCards, generateCards } from '../../../lib/flashcards.mjs';
import { keysFromRequest } from '../../../lib/models/chain.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// القراءة: الكروت المخزنة. مابتحتاجش مفتاح — الجلسة بتشتغل على أي كروت موجودة.
export async function GET(request) {
  const sourceId = new URL(request.url).searchParams.get('sourceId');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'المحاضرة مش محددة' }, { status: 400 });
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { ok: false, code: 'no-team' };
    const source = await getSource({ userId: user.id, teamId: team.id, id: sourceId });
    if (!source) return { ok: false, code: 'missing-source' };
    return { ok: true, ...(await readCards({ sourceId })) };
  });
  return NextResponse.json(out, { status: out.ok ? 200 : 404 });
}

// التوليد: محتاج مفتاح. لو مفيش مفتاح بنرجع كود واضح عشان الشاشة تعرض «ضيف مفتاحك».
export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'مفيش بيانات' }, { status: 400 });
  }
  const sourceId = String(body?.sourceId || '');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'المحاضرة مش محددة' }, { status: 400 });

  // المفتاح من هيدر الطلب (بتاع المستخدم) والـenv بديل.
  const keys = keysFromRequest(request);
  if (!keys.gemini && !keys.groq) {
    return NextResponse.json({ ok: false, code: 'no-key' }, { status: 400 });
  }

  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { ok: false, code: 'no-team' };
    const source = await getSource({ userId: user.id, teamId: team.id, id: sourceId });
    if (!source) return { ok: false, code: 'missing-source' };
    return generateCards({ sourceId, ownerId: user.id, keys, level: body?.level });
  });
  return NextResponse.json(out, { status: out.ok ? 200 : 400 });
}
