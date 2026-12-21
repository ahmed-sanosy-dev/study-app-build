import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { dueReview } from '../../lib/review.mjs';
import { AppShell } from '../../components/shell';
import { ReviewPanel } from '../../components/review-panel';
import { countPhrase } from '../../lib/count';

export const dynamic = 'force-dynamic';

export default async function ReviewPage() {
  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    return dueReview({ userId: user.id, teamId: team.id });
  });
  if (!data) redirect('/login');
  const { due, waiting } = data;

  return (
    <AppShell crumb="تقدمي" title="مراجعة متباعدة">
      <div className="card muted">
        النقاط اللي غلطت فيها بترجع لك على فترات: بعد 4 ساعات لو لسه مش فاكرها، وبعد 3 أيام، وبعدها 7 أيام، وبعدها كل 21 يوم.
      </div>

      {due.length === 0 ? (
        <section className="card" data-testid="review-empty">
          <div className="empty">
            <div className="empty__title">مفيش حاجة مستحقة النهاردة</div>
            <div className="empty__line">
              {waiting.length ? 'في نقاط مستنية دورها، هنرجع ننبهك في وقتها.' : 'أول ما تغلط في سؤال، النقطة بتيجي هنا.'}
            </div>
            <Link className="btn btn--secondary btn--sm" href="/progress">
              شوف تقدّمك
            </Link>
          </div>
        </section>
      ) : (
        <ReviewPanel items={due} />
      )}

      {waiting.length ? (
        <section className="card">
          <div className="card__title">مستنية دورها</div>
          <div className="muted">{countPhrase(waiting.length, 'point')} هترجع بعدين.</div>
        </section>
      ) : null}
    </AppShell>
  );
}
