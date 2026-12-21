import { redirect } from 'next/navigation';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { progressOverview } from '../../lib/progress-overview.mjs';
import { timeReport } from '../../lib/time-report.mjs';
import { completionReport } from '../../lib/completion.mjs';
import { AppShell } from '../../components/shell';
import { EmptyState } from '../../components/states';

export const dynamic = 'force-dynamic';

function pct(part, whole) {
  if (!whole) return null;
  return Math.round((part / whole) * 100);
}

const MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

function dayLabel(value) {
  const d = new Date(value + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.getDate()} ${MONTHS_AR[d.getMonth()]}`;
}

export default async function ProgressPage() {
  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { user, team: null, overview: null, time: null };
    const overview = await progressOverview({ userId: user.id, teamId: team.id });
    const time = await timeReport({ userId: user.id });
    const completion = await completionReport({ userId: user.id, teamId: team.id });
    return { user, team, overview, time, completion };
  });

  if (!data) redirect('/login');
  const { overview, time, completion } = data;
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
        <div className="card__title">ابدأ بيه</div>
        {overview?.untouched?.length ? (
          <ul className="list">
            {overview.untouched.map((s) => (
              <li key={s.id} className="list__row">
                <Link className="list__main" href={`/sources/${s.id}`}>
                  <div className="row__title">محاضرة لسه ماتذاكرتش</div>
                  <div className="row__sub">
                    {s.title} · {pluralizeAr(s.page_count, 'صفحة واحدة', 'صفحتين', 'صفحات')} · مفيش عليها إجابة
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

      <section className="card" data-testid="completion-report">
        <div className="card__title">تقرير الاكتمال</div>
        {!completion?.lectures?.length ? (
          <div className="muted">مفيش محاضرات لسه.</div>
        ) : (
          <>
            <div className="stats">
              <div className="stat">
                <div className="stat__n" data-testid="completion-percent">{completion.totals.percent}٪</div>
                <div className="stat__l">متوسط اكتمال المحاضرات</div>
              </div>
              <div className="stat">
                <div className="stat__n">{completion.totals.finishedLectures}</div>
                <div className="stat__l">محاضرة كاملة من {pluralizeAr(completion.totals.lectures, 'محاضرة واحدة', 'محاضرتين', 'محاضرات')}</div>
              </div>
              <div className="stat">
                <div className="stat__n">{completion.totals.noText}</div>
                <div className="stat__l">محاضرة من غير نص</div>
              </div>
            </div>
            <ul className="list mt-3">
              {completion.lectures.map((item) => (
                <li key={item.id} className="list__row">
                  <Link className="list__main" href={'/sources/' + item.id}>
                    <div className="row__title">{item.title}</div>
                    <div className="row__sub">
                      {item.subjectName} · {item.finished} من {pluralizeAr(item.total, 'مخرج واحد', 'مخرجين', 'مخارج')} · {item.percent}٪
                    </div>
                    <div className="row__sub">
                      {item.items.map((kind) => (kind.done ? '✓ ' : '— ') + kind.label).join(' · ')}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {completion.examRuns.length ? (
              <div className="row__sub mt-3">
                آخر محاكاة امتحان: {completion.examRuns.map((run) => (run.score === null ? 'محتاج تصحيح' : run.score + '٪')).join(' · ')}
              </div>
            ) : null}
          </>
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
                      {m === null ? 'مفيش بيانات' : `${m}٪ إتقان`} · {pluralizeAr(s.lectures, 'محاضرة واحدة', 'محاضرتين', 'محاضرات')} · {pluralizeAr(s.pages, 'صفحة واحدة', 'صفحتين', 'صفحات')}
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
        <div className="card__title">الوقت — آخر {pluralizeAr(time?.days || 14, 'يوم واحد', 'يومين', 'أيام')}</div>
        {!time || time.totals.sessions_all === 0 ? (
          <EmptyState
            title="مفيش وقت مسجل لسه"
            line="الوقت بيتحسب من جلسات المذاكرة الحقيقية: أول ما تحل كويز أو امتحان، الدقايق بتظهر هنا."
          />
        ) : (
          <>
            <div className="stats">
              <div className="stat">
                <div className="stat__n">{time.totals.minutes_week}</div>
                <div className="stat__l">دقيقة آخر ٧ أيام</div>
              </div>
              <div className="stat">
                <div className="stat__n">{time.totals.minutes_today}</div>
                <div className="stat__l">دقيقة النهارده</div>
              </div>
            </div>
            <div className="stats mt-3">
              <div className="stat">
                <div className="stat__n">{time.totals.average_per_active_day}</div>
                <div className="stat__l">متوسط اليوم اللي بتذاكر فيه</div>
              </div>
              <div className="stat">
                <div className="stat__n">{time.totals.active_days}</div>
                <div className="stat__l">أيام فيها مذاكرة</div>
              </div>
            </div>

            <div className="stack mt-3">
              {time.byDay.map((d) => (
                <div className="row row--flat" key={d.day}>
                  <div className="row__text">
                    <div className="row__title">{dayLabel(d.day)}</div>
                    <div className="row__sub">
                      {d.minutes} دقيقة · {d.sessions} جلسة
                    </div>
                  </div>
                  <div className="progress" style={{ inlineSize: 96 }}>
                    <i style={{ inlineSize: Math.max(d.share, d.minutes ? 4 : 0) + '%' }} />
                  </div>
                </div>
              ))}
            </div>

            {time.bySubject.length ? (
              <ul className="list mt-3">
                {time.bySubject.map((s) => (
                  <li key={s.name} className="list__row">
                    <div className="list__main">
                      <div className="row__title">{s.name}</div>
                      <div className="row__sub">
                        {s.minutes} دقيقة · {s.sessions} جلسة
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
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
