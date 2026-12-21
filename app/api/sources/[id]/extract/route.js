// استخراج نص محاضرة: Route Handler على Node، ومدة أقصى 300 ثانية و2 جيجا في vercel.json.
// الرفع مش بيعدي من هنا: المتصفح بيرفع على Storage برابط موقّع، والاستخراج بيقرا الملف من التخزين.
import { NextResponse } from 'next/server';
import { withUser } from '../../../../../lib/auth.mjs';
import { myTeam, getSource } from '../../../../../lib/repo.mjs';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function POST(_request, { params }) {
  const { id } = await params;
  const { extractSource } = await import('../../../../../lib/extract.mjs');

  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { status: 400, body: { ok: false, error: 'مفيش فريق' } };
    const source = await getSource({ userId: user.id, teamId: team.id, id });
    if (!source) return { status: 404, body: { ok: false, error: 'المحاضرة مش موجودة' } };
    if (!source.storage_path) return { status: 409, body: { ok: false, error: 'الملف لسه مجاش على التخزين' } };
    const out = await extractSource({ sourceId: source.id });
    return { status: 200, body: out };
  });

  if (!result) return NextResponse.json({ ok: false, error: 'مش داخل' }, { status: 401 });
  return NextResponse.json(result.body, { status: result.status });
}
