// ملخص المكتبة للسيرفر: أرقام ومواد المستخدم الحالي (RLS بتتحكم).
// المكتبة المحلية في المتصفح بتقارن نفسها بالأرقام دي، فالشاشة تقول الحقيقة:
// كام مادة على السيرفر وكام على الجهاز.
import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { myTeam, librarySummary, listSubjects } from '../../../../lib/repo.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { counts: { subjects: 0, lectures: 0, pages: 0 }, subjects: [] };
    const counts = await librarySummary({ userId: user.id, teamId: team.id });
    const subjects = await listSubjects({ userId: user.id, teamId: team.id });
    return {
      counts,
      subjects: subjects.map((row) => ({
        id: row.id,
        name: row.name,
        mode: row.mode,
        scope: row.scope,
        source_count: row.source_count,
      })),
    };
  });
  if (!out) return NextResponse.json({ ok: false, error: 'مش داخل' }, { status: 401 });
  return NextResponse.json({ ok: true, ...out });
}
