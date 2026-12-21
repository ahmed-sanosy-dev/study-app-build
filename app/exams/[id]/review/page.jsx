import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../../../lib/auth.mjs';
import { examReview } from '../../../../lib/exam-review.mjs';
import { AppShell } from '../../../../components/shell';
import { EmptyState } from '../../../../components/states';
import { countPhrase } from '../../../../lib/count';
import { ChevronIcon } from '../../../../components/icons';

export const dynamic = 'force-dynamic';

export default async function ExamReviewPage({ params }) {
  const { id } = await params;
  const data = await withUser(async (user) => examReview({ examId: id, userId: user.id }));
  if (!data) redirect('/login');

  if (!data.ok) {
    return (
      <AppShell crumb="مراجعة قبل الامتحان" title="الامتحان" back="/exams">
        <EmptyState title="الامتحان مش موجود" line="الامتحان ده مش بتاعك أو اتمسح." action={<Link className="btn btn--secondary" href="/exams">الامتحانات</Link>} />
      </AppShell>
    );
  }

  const { exam, weak, attempts, untouched } = data;
  const left = Number(exam.days_left);

  return (
    <AppShell crumb="مراجعة قبل الامتحان" title={exam.subject_name} back="/exams">
      <div className="card muted">
        {left <= 0
          ? 'الامتحان النهاردة. راجع اللي تحت ده وبس، ومتحاولش تذاكر حاجة جديدة.'
          : `فاضل ${countPhrase(left, 'day')} على الامتحان. دوس على أي نقطة تحت تفتح المحاضرة عند صفحتها.`}
      </div>

      <section className="card" data-testid="exam-review-weak">
        <div className="card__title">أضعف النقاط</div>
        {weak.length === 0 ? (
          <div className="muted">مفيش نقاط ضعف مسجّلة في المادة دي. أول ما تحل كويز وتغلط، هتظهر هنا.</div>
        ) : (
          <ul className="list">
            {weak.map((w, i) => (
              <li className="list__row" key={`${w.source_id}-${w.page_number}-${i}`}>
                <Link className="list__main" href={`/sources/${w.source_id}`}>
                  <div className="row__title">
                    <bdi>{w.source_title}</bdi> · صفحة {w.page_number}
                  </div>
                  <div className="row__sub">غلطت فيها {countPhrase(w.misses, 'miss')}</div>
                </Link>
                <span className="list__go" aria-hidden="true">
                  <ChevronIcon width={16} height={16} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card__title">اللي لسه مافتحتهوش</div>
        {untouched.length === 0 ? (
          <div className="muted">فتحت كل محاضرات المادة.</div>
        ) : (
          <ul className="list">
            {untouched.map((s) => (
              <li className="list__row" key={s.id}>
                <Link className="list__main" href={`/sources/${s.id}`}>
                  <div className="row__title">
                    <bdi>{s.title}</bdi>
                  </div>
                  <div className="row__sub">{countPhrase(s.page_count, 'page')}</div>
                </Link>
                <span className="list__go" aria-hidden="true">
                  <ChevronIcon width={16} height={16} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card__title">محاولاتك في المادة</div>
        <div className="muted">
          {attempts.n === 0
            ? 'لسه محليتش ولا سؤال في المادة دي.'
            : attempts.sim === attempts.n
              ? `${countPhrase(attempts.n, 'question')} في محاكاة امتحان · ${attempts.right} صح`
              : attempts.sim
                ? `${countPhrase(attempts.n, 'question')} · ${attempts.right} صح · منهم ${countPhrase(attempts.sim, 'question')} في محاكاة`
                : `${countPhrase(attempts.n, 'question')} · ${attempts.right} صح`}
        </div>
      </section>

      <div className="row row--flat">
        <Link className="btn btn--primary" href={`/exams/${exam.id}/simulate`}>
          ابدأ المحاكاة
        </Link>
        <Link className="btn btn--secondary" href="/review">
          المراجعة المتباعدة
        </Link>
      </div>
    </AppShell>
  );
}
