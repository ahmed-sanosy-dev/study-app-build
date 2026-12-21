import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getUser } from '../../lib/auth.mjs';
import { AlertIcon } from '../../components/icons';

export const dynamic = 'force-dynamic';

export default async function SignupPage({ searchParams }) {
  const user = await getUser();
  if (user) redirect('/');
  const search = (await searchParams) || {};
  const error = search.error || null;

  return (
    <div className="app">
      <main className="app__main" style={{ paddingBlockStart: 48 }}>
        <div className="stack">
          <header>
            <div className="display">حساب جديد</div>
            <p className="lead mt-2">اسمك وبريدك وكلمة سر، والباقي علينا.</p>
          </header>

          <form action="/api/auth/signup" method="post" className="card stack" noValidate>
            <div className="field">
              <label className="label" htmlFor="full_name">
                الاسم
              </label>
              <input className="input" id="full_name" name="full_name" autoComplete="name" />
            </div>
            <div className="field">
              <label className="label" htmlFor="email">
                البريد
              </label>
              <input className="input" id="email" name="email" type="email" dir="ltr" autoComplete="email" />
            </div>
            <div className="field">
              <label className="label" htmlFor="password">
                كلمة السر
              </label>
              <input className={'input' + (error ? ' input--error' : '')} id="password" name="password" type="password" dir="ltr" autoComplete="new-password" />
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
              إنشاء الحساب
            </button>
          </form>

          <p className="small">
            عندك حساب؟{' '}
            <Link className="accent-text" href="/login">
              ادخل
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
