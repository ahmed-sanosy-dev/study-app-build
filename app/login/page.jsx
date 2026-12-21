import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getUser } from '../../lib/auth.mjs';
import { AlertIcon } from '../../components/icons';
import { APP_NAME } from '../../lib/app-identity.mjs';
import PasskeyLogin from '../../components/passkey-login';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }) {
  const user = await getUser();
  if (user) redirect('/');
  const search = (await searchParams) || {};
  const error = search.error ? 'الإيميل أو كلمة السر غلط' : null;
  const note = search.confirm ? 'اتعمل الحساب. افتح بريدك وأكد الحساب الأول، وبعدها ادخل.' : null;
  const done = search.deleted ? 'اتمسح حسابك.' : null;
  const guestError = search.error === 'guest' ? 'الدخول كضيف مش مفعّل على السيرفر دلوقتي.' : null;

  return (
    <div className="app">
      <main className="app__main" style={{ paddingBlockStart: 48 }}>
        <div className="stack">
          <header>
            <div className="display">{APP_NAME}</div>
            <p className="lead mt-2">ادخل ببريدك وكلمة السر.</p>
          </header>

          {note || done || guestError ? (
            <div className="card muted stack--tight">
              {note ? <p className="small">{note}</p> : null}
              {done ? <p className="small">{done}</p> : null}
              {guestError ? <p className="small">{guestError}</p> : null}
            </div>
          ) : null}

          <form action="/api/auth/signin" method="post" className="card stack" noValidate>
            <div className="field">
              <label className="label" htmlFor="email">
                البريد
              </label>
              <input className="input" id="email" name="email" type="email" dir="ltr" autoComplete="email" defaultValue={search.email || ''} />
            </div>
            <div className="field">
              <label className="label" htmlFor="password">
                كلمة السر
              </label>
              <input className={'input' + (error ? ' input--error' : '')} id="password" name="password" type="password" dir="ltr" autoComplete="current-password" />
              {error ? (
                <span className="err">
                  <AlertIcon />
                  {error}
                </span>
              ) : (
                <span className="hint">8 حروف على الأقل</span>
              )}
            </div>
            <button className="btn btn--primary btn--block" type="submit">
              دخول
            </button>
          </form>

          <div className="card stack">
            <div className="row__title">بمفتاح الجهاز</div>
            <p className="small">لو سجلت مفتاح من الإعدادات، تدخل ببصمة أو وش الجهاز.</p>
            <PasskeyLogin />
          </div>

          <form action="/api/auth/guest" method="post" className="card stack">
            <div className="row__title">من غير حساب</div>
            <p className="small">حساب ضيف مؤقت، من غير بريد ولا كلمة سر، بيتمسح بعد ٧ أيام.</p>
            <button className="btn btn--secondary btn--block" type="submit">
              دخول كضيف
            </button>
          </form>

          <p className="small">
            لسه معندكش حساب؟{' '}
            <Link className="accent-text" href="/signup">
              اعمل حساب
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
