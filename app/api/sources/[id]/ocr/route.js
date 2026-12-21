// قراءة الصفحات الممسوحة على دفعة واحدة. الشاشة بتنده المسار ده لحد ما يخلص،
// فحد الـ300 ثانية مش سقف لأي ملف. الشغل نفسه ليه سقف داخلي أقل، عشان التعليق
// يرجّع 504 نضيف بدل ما الدالة تقعد لحد آخر ثانية وتقفل الاتصال بالداتابيز.
import { NextResponse } from 'next/server';
import { withUser } from '../../../../../lib/auth.mjs';
import { myTeam, getSource } from '../../../../../lib/repo.mjs';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  const { id } = await params;
  const { runOcrChunk, OCR_DEADLINE_MS } = await import('../../../../../lib/ocr-run.mjs');

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const chunk = Number.isInteger(body?.chunk) ? Math.min(Math.max(body.chunk, 1), 25) : undefined;
  // سقف داخلي: أقل من maxDuration، ومفيش داعي نقرب منه
  const deadlineMs = Math.min(Number(body?.deadlineMs) || OCR_DEADLINE_MS, (maxDuration - 30) * 1000);

  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { status: 400, body: { ok: false, error: 'مفيش فريق' } };
    const source = await getSource({ userId: user.id, teamId: team.id, id });
    if (!source) return { status: 404, body: { ok: false, error: 'المحاضرة مش موجودة' } };
    if (!source.storage_path) return { status: 409, body: { ok: false, error: 'الملف لسه مجاش على التخزين' } };
    const out = await runOcrChunk({ sourceId: source.id, chunk, deadlineMs });
    return { status: out.ok ? 200 : out.code === 'timeout' ? 504 : 422, body: out };
  });

  if (!result) return NextResponse.json({ ok: false, error: 'مش داخل' }, { status: 401 });
  return NextResponse.json(result.body, { status: result.status });
}
