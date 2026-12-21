import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../lib/auth.mjs';
import { myTeam, librarySummary, latestSource, todayStudy, profileFor } from '../lib/repo.mjs';
import { AppShell } from '../components/shell';
import { EmptyState, ErrorState, ScreenSkeleton } from '../components/states';
import { BellIcon, BookOpenIcon, CalendarIcon, CheckIcon, FileIcon, LibraryIcon, SlidersIcon, UploadIcon } from '../components/icons';
import { pagesCount, countNoun, countPhrase } from '../lib/count';
import { recommendations } from '../lib/recommendations';
import { CommandBar } from '../components/command-bar';

export const dynamic = 'force-dynamic';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// خانة إحصائية: الرقم كبير والاسم تحته، والقاعدة العربية بتحكم الاتنين
// (0 و1 و2 بيتكتبوا جملة كاملة لأن "1 مادة" غلط)
function Stat({ n, kind }) {
  const value = Math.abs(Math.trunc(Number(n) || 0));
  if (value <= 2) {
    return (
      <div className="stat">
        <div className="stat__n">{countPhrase(value, kind)}</div>
      </div>
    );
  }
  return (
    <div className="stat">
      <div className="stat__n">{value}</div>
      <div className="stat__l">{countNoun(value, kind)}</div>
    </div>
  );
}

function todayLabel() {
  const now = new Date();
  return `${DAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`;
}

function firstName(profile, email) {
  const name = (profile?.full_name || '').trim();
  if (name) return name.split(/\s+/)[0];
  if (email) return email.split('@')[0];
  return 'صاحبي';
}

export default async function HomePage({ searchParams }) {
  const search = (await searchParams) || {};
  const forced = ['loading', 'empty', 'error'].includes(search.state) ? search.state : null;

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const profile = await profileFor({ userId: user.id });
    if (!team) return { user, profile, team: null, summary: null, latest: null, today: null };
    const summary = await librarySummary({ userId: user.id, teamId: team.id });
    const latest = await latestSource({ userId: user.id, teamId: team.id });
    const today = await todayStudy({ userId: user.id });
    // التوصيات مش أساس الصفحة: لو فشلت، الصفحة تفتح عادي من غير القسم
    let recs = [];
    try {
      recs = team ? await recommendations({ userId: user.id, teamId: team.id }) : [];
    } catch (err) {
      recs = [];
    }
    return { user, profile, team, summary, latest, today, recs };
  });

  if (!data) redirect('/login');

  const { profile, team, summary, latest, today, recs } = data;
  const name = firstName(profile, data.user.email);

  return (
    <AppShell
      header={
        <div className="appbar appbar--home">
          <div className="appbar__text grow">
            <div className="display">أهلاً يا {name}</div>
            <div className="small mt-2">النهاردة {todayLabel()}</div>
          </div>
          <Link className="iconbtn" href="/library" aria-label="الإشعارات">
            <BellIcon />
          </Link>
        </div>
      }
    >
      {forced === 'loading' ? (
        <ScreenSkeleton rows={3} />
      ) : forced === 'error' ? (
        <ErrorState line="مش قادرين نجيب بياناتك دلوقتي." retryHref="/" />
      ) : (
        <div className="desk-grid">
          <div className="desk-col desk-col--main stack">
            {!team ? (
              <EmptyState
                icon={<BookOpenIcon />}
                title="مفيش فريق لسه"
                line="الحساب بيتأسس أول ما تفتح التطبيق. لو الرسالة دي بتظهر كل مرة، اخرج وادخل تاني."
                action={
                  <Link className="btn btn--primary btn--sm" href="/settings">
                    الإعدادات
                  </Link>
                }
              />
            ) : null}

            {forced === 'normal' || forced === undefined ? <CommandBar /> : null}

            {forced !== 'empty' && recs && recs.length ? (
              <section className="section" data-testid="recs">
                <div className="section__head">
                  <h2>توصيات النهاردة</h2>
                  <span className="caption">{countPhrase(recs.length, 'suggestion')}</span>
                </div>
                <div className="card card--flush">
                  {recs.map((r) => (
                    <div className={r.hero ? 'row row--hero' : 'row'} key={r.key}>
                      <div className="row__text">
                        <div className="row__title">
                          <bdi>{r.title}</bdi>
                        </div>
                        {r.context ? (
                          <div className="caption">
                            <bdi>{r.context}</bdi>
                          </div>
                        ) : null}
                        <div className="row__sub">{r.reason}</div>
                      </div>
                      <Link className="btn btn--secondary btn--sm" href={r.href}>
                        {r.action}
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="section">
              <div className="section__head">
                <h2>مذاكرة النهاردة</h2>
                
              </div>
              {forced === 'empty' || !today?.sessions ? (
                <div className="card">
                  <div className="empty">
                    <div className="empty__title">مفيش مذاكرة النهاردة</div>
                    <div className="empty__line">افتح محاضرة وابدأ، والوقت هيتسجل لوحده.</div>
                    <Link className="btn btn--secondary btn--sm" href="/library">
                      المكتبة
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="card card--flush">
                  <div className="row row--flat">
                    <span className="icon-circle icon-circle--sm">
                      <CheckIcon />
                    </span>
                    <div className="row__text">
                      <div className="row__title">
                      {today.minutes > 0
                        ? countPhrase(today.minutes, 'minute')
                        : today.sessions === 1
                          ? '1 جلسة'
                          : countPhrase(today.sessions, 'session')}
                    </div>
                      <div className="row__sub">{today.minutes === 0 ? 'الوقت بيتسجل أول ما تفتح محاضرة' : countPhrase(today.minutes, 'minute') + ' مذاكرة'}</div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="section">
              <div className="section__head">
                <h2>آخر محاضرة</h2>
                {latest ? <span className="caption">{pagesCount(latest.page_count)}</span> : null}
              </div>
              {forced === 'empty' || !latest ? (
                <div className="card">
                  <div className="empty">
                    <div className="icon-circle icon-circle--lg">
                      <FileIcon />
                    </div>
                    <div className="empty__title">مفيش محاضرات لسه</div>
                    <div className="empty__line">ارفع أول PDF من المكتبة، وهتلاقيه هنا.</div>
                    <Link className="btn btn--primary btn--sm" href="/library">
                      ارفع محاضرة
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="card card--raised">
                  <div className="row row--flat">
                    <div className="row__text">
                      <div className="row__title">{latest.title}</div>
                      <div className="row__sub">
                        {latest.subject_name} · {pagesCount(latest.page_count)}
                      </div>
                    </div>
                    <span className="icon-circle">
                      <FileIcon />
                    </span>
                  </div>
                  <div className="progress mt-3">
                    <i style={{ inlineSize: '6%' }} />
                  </div>
                  <div className="card__foot">
                    <Link className="btn btn--primary btn--block" href={'/subjects/' + latest.subject_id}>
                      كمّل مذاكرة
                    </Link>
                  </div>
                </div>
              )}
            </section>
          </div>

          <div className="desk-col desk-col--aside stack">
            <section className="section">
              <div className="section__head">
                <h2>مكتبتك</h2>
                <Link className="small link" href="/library">
                  اعرض الكل
                </Link>
              </div>
              <div className="card">
                <div className="stats">
                  <Stat n={summary?.pages} kind="page" />
                  <Stat n={summary?.lectures} kind="lecture" />
                  <Stat n={summary?.subjects} kind="subject" />
                </div>
              </div>
            </section>

            <section className="section">
              <div className="section__head">
                <h2>روابط سريعة</h2>
              </div>
              <div className="actions">
                <Link className="action" href="/library">
                  <span className="icon-circle">
                    <UploadIcon />
                  </span>
                  <span>ارفع محاضرة</span>
                </Link>
                <Link className="action" href="/library">
                  <span className="icon-circle">
                    <LibraryIcon />
                  </span>
                  <span>المكتبة</span>
                </Link>
                <Link className="action" href="/plan">
                  <span className="icon-circle">
                    <CalendarIcon />
                  </span>
                  <span>الخطة</span>
                </Link>
                <Link className="action" href="/settings">
                  <span className="icon-circle">
                    <SlidersIcon />
                  </span>
                  <span>الإعدادات</span>
                </Link>
              </div>
            </section>

          </div>
        </div>
      )}
    </AppShell>
  );
}
