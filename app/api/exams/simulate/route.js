import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { startSession, submitSession } from '../../../../lib/exam-sim.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// محاكاة الامتحان: action = 'start' بتبدأ جلسة، و'submit' بتسلّم الإجابات وتصحح.
// مفيش موديل في الطريق ده: الأسئلة كلها متولدة ومتخزنة قبل كده.
export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const examId = String(body.examId || '');
  if (!examId) return NextResponse.json({ ok: false, code: 'missing-exam' }, { status: 400 });
  const action = String(body.action || 'start');

  const out = await withUser(async (user) => {
    if (action === 'submit') {
      const sessionId = String(body.sessionId || '');
      if (!sessionId) return { status: 400, body: { ok: false, code: 'missing-session' } };
      const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
      const seconds = Number(body.seconds) || null;
      const result = await submitSession({ examId, sessionId, userId: user.id, answers, seconds });
      return { status: 200, body: result };
    }
    const result = await startSession({ examId, userId: user.id });
    return { status: 200, body: result };
  });

  return NextResponse.json(out.body, { status: out.status });
}
