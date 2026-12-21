import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { queueState } from '../../lib/ops.mjs';
import { AppShell } from '../../components/shell';

export const dynamic = 'force-dynamic';

const STATE_LABELS = { queued: 'مستنية', running: 'بتتقرا دلوقتي', done: 'خلصت', failed: 'وقفت', stopped: 'وقفت' };

export default async function QueuePage() {
  const data = await withUser(async (user) => queueState({ userId: user.id }));
  if (!data) redirect('/login');
  const { counts, jobs } = data;

  return (
    <AppShell crumb="المكتبة" title="الطابور">
      <div className="card muted">المحاضرات اللي مستنية القراءة، واللي بتتقرا دلوقتي، واللي وقفت.</div>

      <section className="card">
        <div className="card__title">الحالة دلوقتي</div>
        {counts.length === 0 ? (
          <div className="muted">الطابور فاضي.</div>
        ) : (
          <div className="row row--split">
            {counts.map((c) => (
              <div key={c.state}>
                <div className="stat__n">{c.n}</div>
                <div className="stat__l">{STATE_LABELS[c.state] || c.state}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card__title">آخر المهام</div>
        {jobs.length === 0 ? (
          <div className="muted">مفيش مهام في الطابور.</div>
        ) : (
          <ul className="list">
            {jobs.map((j) => (
              <li key={j.source_id} className="list__row">
                <Link className="list__main" href={`/sources/${j.source_id}`}>
                  <div className="row__title">{j.title || 'محاضرة'}</div>
                  <div className="row__sub">
                    {STATE_LABELS[j.state] || j.state} · محاولات {j.attempts}
                    {j.last_error ? ` · ${j.last_error}` : ''}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
