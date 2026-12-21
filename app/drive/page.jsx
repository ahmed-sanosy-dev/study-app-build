import { redirect } from 'next/navigation';
import { withUser } from '../../lib/auth.mjs';
import { driveConfig, driveCredential } from '../../lib/drive.mjs';
import { AppShell } from '../../components/shell';

export const dynamic = 'force-dynamic';

export default async function DrivePage({ searchParams }) {
  const search = (await searchParams) || {};
  const data = await withUser(async (user) => ({ cred: await driveCredential({ userId: user.id }) }));
  if (!data) redirect('/login');
  const { cred } = data;
  const config = driveConfig();

  return (
    <AppShell crumb="درايف" title="درايف">
      {search.error ? <div className="card muted">{String(search.error)}</div> : null}
      {search.connected === '1' ? <div className="card muted">درايف اتوصل.</div> : null}

      {!config.configured ? (
        <section className="card">
          <div className="card__title">الربط مش متظبط على السيرفر</div>
          <div className="muted">
            الربط محتاج GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET و GOOGLE_REDIRECT_URI في إعدادات السيرفر. من غيرهم مفيش
            صفحة موافقة تفتح، والزرار مش هيعمل حاجة.
          </div>
          <div className="muted">لما الإعدادات تتظبط، الزرار هيوديك على موافقة جوجل وبعدها يرجعك هنا.</div>
        </section>
      ) : cred ? (
        <section className="card">
          <div className="card__title">درايف مربوط</div>
          <div className="muted">
            الربط شغال من {new Date(cred.connected_at).toLocaleDateString('ar-EG')} · الصلاحية: {cred.scope || 'غير محددة'}
          </div>
          <div className="muted">التطبيق بيقرا بس، ومش بيكتب في درايفك.</div>
          <form action="/api/drive/oauth/start" method="get">
            <button className="btn btn--secondary btn--block" type="submit">
              إعادة الربط
            </button>
          </form>
        </section>
      ) : (
        <section className="card">
          <div className="card__title">درايف مش متوصل</div>
          <div className="muted">اربط درايف، اختار فولدر، والمحاضرات بتترتب في مواد لوحدها.</div>
          <form action="/api/drive/oauth/start" method="get">
            <button className="btn btn--primary btn--block" type="submit">
              اربط درايف
            </button>
          </form>
        </section>
      )}
    </AppShell>
  );
}
