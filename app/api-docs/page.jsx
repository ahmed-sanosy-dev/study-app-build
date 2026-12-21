import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { listApiKeys } from '../../lib/api-keys.mjs';
import { AppShell } from '../../components/shell';
import { createKeyAction, revokeKeyAction } from './actions';

export const dynamic = 'force-dynamic';

export default async function ApiDocsPage({ searchParams }) {
  const search = (await searchParams) || {};
  const data = await withUser(async (user) => ({ keys: await listApiKeys({ userId: user.id }) }));
  if (!data) redirect('/login');
  const jar = await cookies();
  const freshKey = jar.get('new_api_key')?.value || null;
  const active = data.keys.filter((k) => !k.revoked_at);

  return (
    <AppShell crumb="المفتاح والتوثيق" title="الـAPI">
      {freshKey ? (
        <section className="card">
          <div className="card__title">مفتاحك الجديد — هيظهر مرة واحدة بس</div>
          <div className="muted" dir="ltr" style={{ wordBreak: 'break-all' }}>
            {freshKey}
          </div>
          <div className="muted">انسخه دلوقتي. لو ضاع، ولّد واحد جديد والقديم بيتلغي.</div>
        </section>
      ) : null}

      <section className="card">
        <div className="card__title">إيه ده</div>
        <div className="muted">
          مسارات قراءة بس لمكتبتك، بمفتاح شخصي بيخصك إنت. المفتاح بيتخزن مشفّر (hash) عندنا، ومش بنقدر نقراه بعد ما
          يولّد.
        </div>
        <div className="muted" dir="ltr" style={{ wordBreak: 'break-all' }}>
          curl -H &quot;Authorization: Bearer sk_live_…&quot; /api/v1/subjects
        </div>
        <ul className="list">
          <li className="list__row">
            <div className="list__main">
              <div className="row__sub">من غير مفتاح أو بمفتاح غلط: ٤٠١.</div>
            </div>
          </li>
          <li className="list__row">
            <div className="list__main">
              <div className="row__sub">مفتاح في الرابط (?key= أو ?token=): ٤٠٠ — الرابط بيتسجل، فالمفتاح في الهيدر بس.</div>
            </div>
          </li>
        </ul>
      </section>

      <section className="card">
        <div className="card__title">المسارات</div>
        <ul className="list">
          <li className="list__row">
            <div className="list__main">
              <div className="row__title" dir="ltr">GET /api/v1/library</div>
              <div className="row__sub">محاضراتك وصفحاتها: العنوان، المادة، عدد الصفحات، وأول ٤٠٠ حرف من كل صفحة.</div>
            </div>
          </li>
          <li className="list__row">
            <div className="list__main">
              <div className="row__title" dir="ltr">GET /api/v1/subjects</div>
              <div className="row__sub">موادك وعدد الصفحات والمحاضرات في كل مادة.</div>
            </div>
          </li>
        </ul>
      </section>

      <section className="card">
        <div className="card__title">مفتاحك</div>
        {active.length === 0 ? (
          <div className="muted">مفيش مفتاح شغّال. ولّد واحد عشان تستخدم الـAPI.</div>
        ) : (
          <ul className="list">
            {active.map((k) => (
              <li key={k.id} className="list__row">
                <div className="list__main">
                  <div className="row__title">{k.name}</div>
                  <div className="row__sub" dir="ltr">
                    {k.key_prefix}…
                  </div>
                </div>
                <form action={revokeKeyAction}>
                  <input type="hidden" name="key_id" value={k.id} />
                  <button className="btn btn--ghost" type="submit">
                    ألغي
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={createKeyAction} className="stack">
          <label className="field">
            <span className="field__label">اسم المفتاح</span>
            <input className="input" name="name" type="text" placeholder="مثال: سكربت المذاكرة" />
          </label>
          <button className="btn btn--primary btn--block" type="submit">
            ولّد مفتاح
          </button>
        </form>
        <Link className="btn btn--ghost btn--block" href="/settings">
          رجوع للإعدادات
        </Link>
      </section>
    </AppShell>
  );
}
