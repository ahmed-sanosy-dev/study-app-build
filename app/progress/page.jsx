import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { progressOverview } from '../../lib/progress-overview.mjs';
import { AppShell } from '../../components/shell';
import { EmptyState } from '../../components/states';

export const dynamic = 'force-dynamic';

function pct(part, whole) {
  if (!whole) return null;
  return Math.round((part / whole) * 100);
}

export default async function ProgressPage() {
  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { user, team: null, overview: null };
    const overview = await progressOverview({ userId: user.id, teamId: team.id });
    return { user, team, overview };
  });

  if (!data) redirect('/login');
  const { overview } = data;
  const totals = overview?.totals || { lectures: 0, pages: 0, attempts: 0, correct: 0, weak: 0, due: 0 };

  return (
    <AppShell crumb="الإتقان ونقاط الضعف" title="تقدمك">
      <section className="card">
        <div className="card__title">الإتقان الكلي</div>
        {overview?.mastery === null ? (
          <EmptyState
            title="مفيش بيانات لسه"
            line="النسبة بتتحسب من محاولاتك الحقيقية بس. ابدأ كويز على أي محاضرة، وأول ما تجاوب هتلاقي رقم هنا."
          />
        ) : (
          <>
            <div className="stat__n">{overview.mastery}٪</div>
            <div className="muted">
              من {totals.attempts} محاولة · {totals.correct} صح
            </div>
          </>
        )}
        <div className="row row--split">
          <div>
            <div className="stat__n">{totals.pages}</div>
            <div className="stat__l">صفحة</div>
          </div>
          <div>
            <div className="stat__n">{totals.lectures}</div>
            <div className="stat__l">محاضرة</div>
          </div>
          <div>
            <div className="stat__n">{totals.weak}</div>
            <div className="stat__l">نقطة ضعف</div>
          </div>
          <div>
            <div className="stat__n">{totals.due}</div>
            <div className="stat__l">مستحقة النهاردة</div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card__title">ابدأ بإيه</div>
        {overview?.untouched?.length ? (
          <ul className="list">
            {overview.untouched.map((s) => (
              <li key={s.id} className="list__row">
                <Link className="list__main" href={`/sources/${s.id}`}>
                  <div className="row__title">محاضرة لسه مااتذاكرتش</div>
                  <div className="row__sub">
                    «{s.title}» {s.page_count} صفحة ومفيش عليها أي إجابة.
                  </div>
                </Link>
                <Link className="btn btn--secondary btn--sm" href={`/sources/${s.id}`}>
                  ابدأ كويز
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="muted">
            {totals.lectures === 0
              ? 'مفيش محاضرات لسه. ارفع أول PDF من المكتبة وابدأ كويز.'
              : 'كل محاضراتك اتذاكرت. كمّل من نقاط الضعف تحت.'}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card__title">المواد</div>
        {overview?.subjects?.length ? (
          <ul className="list">
            {overview.subjects.map((s) => {
              const m = pct(s.correct, s.attempts);
              return (
                <li key={s.id} className="list__row">
                  <Link className="list__main" href={`/subjects/${s.id}`}>
                    <div className="row__title">{s.name}</div>
                    <div className="row__sub">
                      {m === null ? 'مفيش بيانات' : `${m}٪ إتقان`} · {s.lectures} محاضرة · {s.pages} صفحة
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="muted">مفيش مواد لسه.</div>
        )}
      </section>

      <section className="card">
        <div className="card__title">نقاط الضعف</div>
        {overview?.weakPoints?.length ? (
          <ul className="list">
            {overview.weakPoints.map((w, i) => (
              <li key={`${w.source_id}-${w.page_number}-${i}`} className="list__row">
                <Link className="list__main" href={`/sources/${w.source_id}`}>
                  <div className="row__title">صفحة {w.page_number}</div>
                  <div className="row__sub">
                    {w.source_title} · غلطت فيها {w.misses} مرة
                    {w.due_at ? ' · مستحقة للمراجعة' : ''}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="muted">مفيش نقاط ضعف مسجلة. أي صفحة تغلط فيها بتظهر هنا بموعد مراجعتها.</div>
        )}
      </section>
    </AppShell>
  );
}
