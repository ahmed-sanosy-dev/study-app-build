import { redirect } from 'next/navigation';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { resumeState } from '../../lib/ops.mjs';
import { AppShell } from '../../components/shell';

export const dynamic = 'force-dynamic';

export default async function ResumePage() {
  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { sources: [] };
    return resumeState({ userId: user.id, teamId: team.id });
  });
  if (!data) redirect('/login');
  const { sources } = data;

  return (
    <AppShell crumb="المكتبة" title="الناقص">
      <div className="card muted">اللي اتقطع في القراءة أو التوليد، والاستكمال بيكمّل من مكانه مش من الأول.</div>

      {sources.length === 0 ? (
        <div className="card">
          <div className="empty">
            <div className="empty__title">مفيش ناقص</div>
            <div className="empty__line">كل المحاضرات اللي عندك اتقرت، وكل التوليد اللي طلبته خلص.</div>
          </div>
        </div>
      ) : (
        <section className="card">
          <div className="card__title">محتاج تكملة</div>
          <ul className="list">
            {sources.map((s) => (
              <li key={s.id} className="list__row">
                <Link className="list__main" href={`/sources/${s.id}`}>
                  <div className="row__title">{s.title}</div>
                  <div className="row__sub">
                    {s.status === 'extracted' ? 'الصفحات اتقرت' : `الحالة: ${s.status}`}
                    {s.pending_review ? ` · ${pluralizeAr(s.pending_review, 'صفحة واحدة', 'صفحتين', 'صفحات')} محتاجة تأكيد` : ''}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AppShell>
  );
}
