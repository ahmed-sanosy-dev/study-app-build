// مادة سيرفر من مادة محلية: بندوّر على مادة بنفس الاسم لنفس المالك، ولو مفيش بنعملها.
// التكرار مقصود إنه مايعملش صف تاني، عشان تبديل الوضع يتنفذ مرة واحدة.
import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { myTeam, findOrCreateSubject } from '../../../../lib/repo.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'مفيش بيانات' }, { status: 400 });
  }
  const name = String(body?.name || '').trim();
  const scope = body?.scope === 'team' ? 'team' : 'private';
  if (!name) return NextResponse.json({ ok: false, error: 'اسم المادة ناقص' }, { status: 400 });

  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { status: 400, body: { ok: false, error: 'مفيش فريق' } };
    const subject = await findOrCreateSubject({ userId: user.id, teamId: team.id, name, scope, mode: 'server' });
    return { status: 200, body: { ok: true, subjectId: subject.id, created: !!subject.created, mode: subject.mode } };
  });

  if (!out) return NextResponse.json({ ok: false, error: 'مش داخل' }, { status: 401 });
  return NextResponse.json(out.body, { status: out.status });
}
