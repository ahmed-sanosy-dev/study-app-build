import { redirect } from 'next/navigation';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { usageReport, purposeLabel } from '../../lib/ops.mjs';
import { AppShell } from '../../components/shell';

export const dynamic = 'force-dynamic';

function n(value) {
  return Number(value || 0).toLocaleString('en-US');
}

export default async function UsagePage() {
  const data = await withUser(async (user) => usageReport({ userId: user.id, days: 30 }));
  if (!data) redirect('/login');
  const { models, purposes, days } = data;

  return (
    <AppShell crumb="تقرير الاستخدام" title="الاستخدام">
      <div className="card muted">
        طلبات الموديلات والتوكنز في آخر {pluralizeAr(days, 'يوم واحد', 'يومين', 'أيام')} — من عدّاد القاعدة نفسه.
      </div>
      <Link className="btn btn--ghost" href="/settings">
        رجوع للإعدادات
      </Link>

      <section className="card">
        <div className="card__title">كل موديل</div>
        {models.length === 0 ? (
          <div className="muted">مفيش استخدام مسجّل في الفترة دي.</div>
        ) : (
          <ul className="list">
            {models.map((m) => (
              <li key={`${m.provider}-${m.model_id}`} className="list__row">
                <div className="list__main">
                  <div className="row__title">
                    {m.model_id} ({m.provider})
                  </div>
                  <div className="row__sub">
                    {n(m.requests)} طلب · {n(m.tokens_in)} توكن داخل · {n(m.tokens_out)} توكن خارج
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card__title">الاستخدام بيتصرف في إيه</div>
        {purposes.length === 0 ? (
          <div className="muted">مفيش بيانات.</div>
        ) : (
          <ul className="list">
            {purposes.map((p) => (
              <li key={p.purpose} className="list__row">
                <div className="list__main">
                  <div className="row__title">{purposeLabel(p.purpose)}</div>
                  <div className="row__sub">
                    {n(p.requests)} طلب · {n(p.tokens_in)} توكن داخل · {n(p.tokens_out)} توكن خارج
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
