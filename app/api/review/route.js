import { NextResponse } from 'next/server';
import { withUser } from '../../../lib/auth.mjs';
import { myTeam } from '../../../lib/repo.mjs';
import { dueReview, answerReview } from '../../../lib/review.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    return { status: 200, body: { ok: true, ...(await dueReview({ userId: user.id, teamId: team.id })) } };
  });
  return NextResponse.json(out.body, { status: out.status });
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const id = String(body.id || '');
  if (!id) return NextResponse.json({ ok: false, error: 'النقطة مش محددة' }, { status: 400 });
  const out = await withUser(async (user) => ({
    status: 200,
    body: await answerReview({ userId: user.id, id, known: Boolean(body.known) }),
  }));
  return NextResponse.json(out.body, { status: out.status });
}
