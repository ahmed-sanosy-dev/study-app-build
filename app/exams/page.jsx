import { redirect } from 'next/navigation';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam, listSubjects, listExams, nearestExam } from '../../lib/repo.mjs';
import { AppShell } from '../../components/shell';
import { EmptyState } from '../../components/states';
import { createExamAction, deleteExamAction } from './actions';

export const dynamic = 'force-dynamic';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function dateLabel(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function daysLeft(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export default async function ExamsPage({ searchParams }) {
  const search = (await searchParams) || {};

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { subjects: [], exams: [], nearest: null };
    const [subjects, exams, nearest] = await Promise.all([
      listSubjects({ userId: user.id, teamId: team.id }),
      listExams({ userId: user.id, teamId: team.id }),
      nearestExam({ userId: user.id, teamId: team.id }),
    ]);
    return { subjects, exams, nearest };
  });

  if (!data) redirect('/login');
  const { subjects, exams, nearest } = data;

  return (
    <AppShell crumb="امتحان جديد" title="الامتحانات">
      {search.saved === 'exam' ? <div className="card muted">الامتحان اتضاف.</div> : null}
      {search.deleted === 'exam' ? <div className="card muted">الامتحان اتمسح.</div> : null}
      {search.error ? <div className="card muted">{String(search.error)}</div> : null}

      {subjects.length === 0 ? (
        <EmptyState
          title="مفيش مواد لسه"
          line="اعمل مادة الأول من المكتبة، وبعدها تقدر تضيف امتحانها."
          action={
            <Link className="btn btn--primary" href="/library">
              المكتبة
            </Link>
          }
        />
      ) : (
        <form action={createExamAction} className="card stack">
          <div className="card__title">امتحان جديد</div>
          <div className="muted">الخطة بتتولد من أقرب امتحان عندك.</div>

          <label className="field">
            <span className="field__label">المادة</span>
            <select className="input" name="subject_id" defaultValue={subjects[0].id} required>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">اسم الامتحان (اختياري)</span>
            <input className="input" name="label" type="text" placeholder="مثال: ميدتيرم" />
          </label>

          <label className="field">
            <span className="field__label">النوع</span>
            <select className="input" name="kind" defaultValue="final">
              <option value="final">نهائي</option>
              <option value="practical">عملي</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">التاريخ</span>
            <input className="input" name="date" type="date" required dir="ltr" lang="ar-EG" />
            <span className="muted">يوم/شهر/سنة</span>
          </label>

          <button className="btn btn--primary btn--block" type="submit">
            ضيف الامتحان
          </button>
        </form>
      )}

      <section className="card">
        <div className="card__title">امتحاناتك</div>
        {exams.length === 0 ? (
          <div className="muted">مفيش امتحانات مسجّلة. ضيف أول امتحان من الفورم اللي فوق، والخطة هتتولد لوحدها.</div>
        ) : (
          <ul className="list">
            {exams.map((e) => {
              const left = daysLeft(e.date);
              return (
                <li key={e.id} className="list__row">
                  <div className="list__main">
                    <div className="row__title">
                      {e.label || (e.kind === 'practical' ? 'امتحان عملي' : 'امتحان نهائي')} · {e.subject_name}
                    </div>
                    <div className="row__sub">
                      {dateLabel(e.date)}
                      {left !== null && left >= 0 ? ` · فاضل ${pluralizeAr(left, 'يوم واحد', 'يومين', 'أيام')}` : ''}
                    </div>
                  </div>
                  <div className="row row--flat">
                    <Link className="btn btn--secondary btn--sm" href={'/exams/' + e.id + '/simulate'}>
                      ابدأ المحاكاة
                    </Link>
                    <form action={deleteExamAction}>
                      <input type="hidden" name="exam_id" value={e.id} />
                      <button className="btn btn--ghost btn--sm" type="submit">
                        امسح
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="muted">
          الخطة بتتولد من أقرب امتحان، وبتتوزع على الأيام اللي قبله. تعديل أي امتحان بيجدد الخطة.
        </div>
        <Link className="btn btn--block" href="/plan">
          شوف الخطة
        </Link>
      </section>

      {nearest ? (
        <div className="card muted">
          أقرب امتحان: {nearest.subject_name} — {dateLabel(nearest.date)}
        </div>
      ) : null}
    </AppShell>
  );
}
