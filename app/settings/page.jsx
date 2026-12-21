import { redirect } from 'next/navigation';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { withUser } from '../../lib/auth.mjs';
import { myTeam, profileFor } from '../../lib/repo.mjs';
import { setLibraryModeAction, setProfileNameAction } from './actions';
import { accountInventory, guestInfo } from '../../lib/account.mjs';
import { listPasskeys } from '../../lib/passkeys.mjs';
import PasskeyPanel from '../../components/passkey-panel';
import ModelKeyPanel from '../../components/model-key-panel';
import { AppShell } from '../../components/shell';
import { EmptyState, ErrorState, ScreenSkeleton, Toast } from '../../components/states';
import { MonitorIcon, MoonIcon, SunIcon, UserIcon } from '../../components/icons';
import InstallButton from '../../components/install-button';
import LocalSettingsCard from '../../components/local/local-settings-card';

export const dynamic = 'force-dynamic';

const THEMES = [
  { value: 'system', label: 'زي النظام', Icon: MonitorIcon },
  { value: 'light', label: 'فاتح', Icon: SunIcon },
  { value: 'dark', label: 'ليلي', Icon: MoonIcon },
];

export default async function SettingsPage({ searchParams }) {
  const search = (await searchParams) || {};
  const forced = ['loading', 'empty', 'error'].includes(search.state) ? search.state : null;
  const currentTheme = (await cookies()).get('theme')?.value || 'system';

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const profile = await profileFor({ userId: user.id });
    const inv = await accountInventory({ userId: user.id });
    const guest = await guestInfo({ userId: user.id });
    const passkeys = await listPasskeys({ userId: user.id }).catch(() => []);
    return { user, team, profile, inv, guest, passkeys };
  });

  if (!data) redirect('/login');

  const { user, team, profile, inv, guest, passkeys } = data;
  const missingProfile = forced === 'empty' || !profile;

  return (
    <AppShell title="الإعدادات" crumb={team ? team.name : 'من غير فريق'}>
      {search.delete === 'confirm' ? (
        <div className="card muted">لازم تكتب «احذف حسابي» بالظبط عشان الحذف يتم.</div>
      ) : null}
      {search.delete === 'failed' ? (
        <div className="card muted">الحذف ماحصلش. جرّب تاني، ولو اتكرر قول لنا.</div>
      ) : null}
      {forced === 'loading' ? (
        <ScreenSkeleton rows={3} />
      ) : forced === 'error' ? (
        <ErrorState line="مش قادرين نقرا إعداداتك دلوقتي." retryHref="/settings" />
      ) : missingProfile ? (
        <EmptyState
          title="مفيش بيانات حساب لسه"
          line="الحساب بيتأسس أول ما تدخل. اقفل الصفحة وارجع تاني."
          action={
            <Link className="btn btn--secondary btn--sm" href="/">
              الرئيسية
            </Link>
          }
        />
      ) : (
        <div className="desk-grid">
          <div className="desk-col desk-col--main stack">
          <section className="card">
            <div className="row row--flat">
              <span className="icon-circle icon-circle--sm">
                <UserIcon />
              </span>
              <div className="row__text">
                <div className="row__title">{profile.full_name || 'من غير اسم'}</div>
                {user.email ? <div className="row__sub ltr">{user.email}</div> : null}
              </div>
              <span className={'badge ' + (team ? 'badge--shared' : 'badge--private')}>{team ? 'عضو فريق' : 'من غير فريق'}</span>
            </div>
            <form action={setProfileNameAction} className="stack mt-3">
              <div className="field">
                <label className="label" htmlFor="full_name">
                  الاسم
                </label>
                <input className="input" id="full_name" name="full_name" defaultValue={profile.full_name || ''} placeholder="اسمك" />
              </div>
              <button className="btn btn--secondary btn--sm" type="submit">
                احفظ الاسم
              </button>
            </form>
          </section>

          <section className="section">
            <div className="section__head">
              <h2>الشكل</h2>
            </div>
            <div className="card">
              <p className="small">اختار الوضع. «زي النظام» بيمشي على إعداد الجهاز.</p>
              <form action="/api/theme" method="post" className="mt-3">
                <input type="hidden" name="next" value="/settings" />
                <div className="segmented">
                  {THEMES.map(({ value, label, Icon }) => (
                    <button
                      key={value}
                      type="submit"
                      name="theme"
                      value={value}
                      className={'segmented__item' + (currentTheme === value ? ' is-active' : '')}
                      aria-pressed={currentTheme === value}
                    >
                      <span className="stack--row" style={{ gap: 6, justifyContent: 'center' }}>
                        <Icon className="icon icon--sm" />
                        {label}
                      </span>
                    </button>
                  ))}
                </div>
              </form>
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2>الوضع المحلي</h2>
            </div>
            <LocalSettingsCard />
          </section>

          <section className="section">
            <div className="section__head">
              <h2>سطّب التطبيق على الشاشة</h2>
            </div>
            <div className="card stack">
              <p className="small">
                التطبيق بيشتغل من المتصفح، وتقدر تسطّبه زي أي تطبيق: أيقونة على الشاشة، بيفتح من
                غير شريط المتصفح، وبيفتح من غير نت ويوري اللي زرته قبل كده.
              </p>
              <InstallButton />

              <div className="stack--tight">
                <div className="row__title">آيفون — من Safari</div>
                <ol className="steps">
                  <li>افتح التطبيق في Safari. لازم Safari نفسه، مش كروم ولا متصفح جوه تطبيق تاني.</li>
                  <li>
                    دوس زرار المشاركة (المربع اللي فيه سهم طالع) — في النص تحت أو جنب شريط العنوان
                    حسب شكل التابات عندك.
                  </li>
                  <li>انزل في القايمة ودوس «إضافة إلى الشاشة الرئيسية».</li>
                  <li>سيب «فتح كتطبيق ويب» مفتوح، وبعدين دوس «إضافة».</li>
                </ol>
              </div>

              <div className="stack--tight">
                <div className="row__title">أندرويد — من Chrome</div>
                <ol className="steps">
                  <li>افتح التطبيق في Chrome.</li>
                  <li>دوس التلات نقط اللي فوق على اليمين.</li>
                  <li>
                    دوس «تثبيت التطبيق». لو مالقتهاش، دوس «تثبيت وإنشاء اختصار» وبعدين «تثبيت».
                  </li>
                  <li>دوس «تثبيت» في النافذة اللي هتفتح.</li>
                </ol>
              </div>

              <p className="caption">لو الخيار مش موجود خالص، حدّث المتصفح الأول وجرّب تاني.</p>
            </div>
          </section>

          </div>

          <div className="desk-col desk-col--aside stack">
          <section className="section">
            <div className="section__head">
              <h2>المكتبة</h2>
            </div>
            <div className="card">
              <p className="small">المكتبة المشتركة بتفتح لكل الفريق، والخاصة ليك لوحدك.</p>
              <form action={setLibraryModeAction} className="stack mt-3">
                <div className="field">
                  <label className="label" htmlFor="mode">
                    الافتراضي للمواد الجديدة
                  </label>
                  <select className="input" id="mode" name="mode" defaultValue={profile.library_mode}>
                    <option value="team">مشتركة مع الفريق</option>
                    <option value="private">خاصة بيا</option>
                  </select>
                </div>
                <button className="btn btn--secondary btn--sm" type="submit">
                  احفظ
                </button>
              </form>
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2>التشغيل</h2>
            </div>
            <div className="card stack">
              <Link className="btn btn--secondary btn--block" href="/usage">
                تقرير الاستخدام
              </Link>
              <Link className="btn btn--secondary btn--block" href="/queue">
                طابور القراءة
              </Link>
              <Link className="btn btn--secondary btn--block" href="/resume">
                الناقص
              </Link>
              <Link className="btn btn--secondary btn--block" href="/privacy">
                الخصوصية
              </Link>
            </div>
          </section>

          <section className="section">
            <form action="/api/auth/signout" method="post">
              <button className="btn btn--danger btn--block" type="submit">
                خروج
              </button>
            </form>
          </section>

          <section className="section">
            <div className="section__head">
              <h2>مفتاح الموديل</h2>
            </div>
            <div className="card">
              <ModelKeyPanel />
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2>مفاتيح الدخول</h2>
            </div>
            <div className="card">
              <PasskeyPanel count={(passkeys || []).length} />
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2>حذف الحساب</h2>
            </div>
            <div className="card stack">
              {guest && guest.is_guest ? (
                <p className="small">
                  ده حساب ضيف. بيتمسح لوحده بعد{' '}
                  {guest.guest_expires_at
                    ? new Date(guest.guest_expires_at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })
                    : 'مدة قصيرة'}
                  .
                </p>
              ) : null}
              <p className="small">
                الحذف بيمسح محاضراتك ({inv.lectures}) وموادك ({inv.subjects}) ورسايلك في الشات
                ({inv.messages})، ومش بيرجع.
                {inv.shared_lectures > 0
                  ? ` ومنهم ${pluralizeAr(inv.shared_lectures, 'محاضرة واحدة', 'محاضرتين', 'محاضرات')} في المكتبة المشتركة، وهتتمسح هي كمان للفريق.`
                  : ''}
              </p>
              <form action="/api/account/delete" method="post" className="stack">
                <div className="field">
                  <label className="label" htmlFor="confirm">
                    اكتب «احذف حسابي» عشان تأكد
                  </label>
                  <input className="input" id="confirm" name="confirm" dir="rtl" autoComplete="off" />
                </div>
                <button className="btn btn--danger btn--block" type="submit">
                  احذف حسابي
                </button>
              </form>
            </div>
          </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
