import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { listPlans, planItems, nearestExam } from '../../lib/repo.mjs';
import { generatePlanAction, rescheduleAction, rescueAction, toggleItemAction } from './actions';
import { AppShell } from '../../components/shell';
import { EmptyState, ErrorState, ScreenSkeleton } from '../../components/states';
import { CalendarIcon, CheckIcon, BookOpenIcon } from '../../components/icons';

export const dynamic = 'force-dynamic';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function dayLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export default async function PlanPage({ searchParams }) {
  const search = (await searchParams) || {};
  const forced = ['loading', 'empty', 'error'].includes(search.state) ? search.state : null;

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const nearest = team ? await nearestExam({ userId: user.id, teamId: team.id }) : null;
    const plans = await listPlans({ userId: user.id });
    const withItems = [];
    for (const plan of plans) {
      withItems.push({ ...plan, items_list: await planItems({ userId: user.id, planId: plan.id }) });
    }
    return { plans: withItems, nearest };
  });

  if (!data) redirect('/login');
  const plans = forced === 'empty' ? [] : data.plans;
  const totalItems = plans.reduce((sum, plan) => sum + (plan.items || 0), 0);
  const doneItems = plans.reduce((sum, plan) => sum + (plan.done_items || 0), 0);

  return (
    <AppShell title="الخطة" crumb="مذاكرة مرتبة">
      {forced === 'loading' ? (
        <ScreenSkeleton rows={3} />
      ) : forced === 'error' ? (
        <ErrorState line="مش قادرين نجيب خطتك دلوقتي." retryHref="/plan" />
      ) : (
        <div className="desk-grid">
          <div className="desk-col desk-col--main stack">
            {search.error ? <div className="card muted">{String(search.error)}</div> : null}

            {data.nearest ? (
              <div className="card stack">
                <div className="card__title">أقرب امتحان</div>
                <div className="muted">
                  {data.nearest.subject_name} — {dayLabel(data.nearest.date)}
                </div>
                <form action={generatePlanAction}>
                  <button className="btn btn--primary btn--block" type="submit">
                    {plans.length === 0 ? 'ولّد الخطة' : 'أعد الجدولة'}
                  </button>
                </form>
                <form action={rescueAction}>
                  <button className="btn btn--secondary btn--block" type="submit">
                    خطة إنقاذ
                  </button>
                </form>
                <Link className="btn btn--secondary btn--block" href="/exams">
                  امتحاناتك
                </Link>
              </div>
            ) : (
              <EmptyState
                icon={<CalendarIcon />}
                title="مفيش امتحان مسجّل"
                line="ضيف امتحاناتك، والخطة هتتولد من أقرب واحد فيهم."
                action={
                  <Link className="btn btn--secondary btn--sm" href="/exams">
                    امتحاناتك
                  </Link>
                }
              />
            )}

            {search.saved === 'plan' ? <div className="card muted">الخطة اتولّدت من أقرب امتحان.</div> : null}
            {search.saved === 'reschedule' ? <div className="card muted">الباقي اتوزع تاني على الأيام اللي فاضلة.</div> : null}
            {search.saved === 'rescue' ? <div className="card muted">خطة الإنقاذ اتولّدت.</div> : null}
            {search.warning ? <div className="card muted">{String(search.warning)}</div> : null}

            {plans.length === 0 ? (
              <EmptyState
                icon={<BookOpenIcon />}
                title="مفيش خطة لسه"
                line="الخطة بتتولّد من محاضراتك وامتحاناتك، وبتتوزع على الأيام. لسه مفيش خطة متولدة."
                action={
                  <Link className="btn btn--secondary btn--sm" href="/library">
                    ابدأ من المكتبة
                  </Link>
                }
              />
            ) : null}
          {plans.map((plan) => {
            const total = plan.items || 0;
            const done = plan.done_items || 0;
            const percent = total ? Math.round((done / total) * 100) : 0;
            return (
              <section className="section section--flush" key={plan.id}>
                <div className="section__head">
                  <h2>{plan.subject_name || 'خطة عامة'} — بنود المادة</h2>
                  <span className="caption">
                    {done} من {total}
                  </span>
                </div>
                <div className="card">
                  <form action={rescheduleAction} style={{ marginBlockEnd: 14 }}>
                    <input type="hidden" name="plan_id" value={plan.id} />
                    <button className="btn btn--secondary btn--sm btn--block" type="submit">
                      وزّع الباقي على الأيام الفاضلة
                    </button>
                  </form>
                  <div className="progress">
                    <i style={{ inlineSize: Math.max(percent, 2) + '%' }} />
                  </div>
                  <div className="mt-3">
                    {plan.items_list.length === 0 ? (
                      <p className="small">الخطة دي لسه من غير بنود.</p>
                    ) : (
                      plan.items_list.map((item) => (
                        <div className="row row--flat" key={item.id}>
                          <form action={toggleItemAction}>
                            <input type="hidden" name="item_id" value={item.id} />
                            <input type="hidden" name="done" value={item.done ? '0' : '1'} />
                            <button
                              className={'checkbox' + (item.done ? ' is-done' : '')}
                              type="submit"
                              aria-label={item.done ? 'رجّع البند' : 'علّم كخلص'}
                            >
                              {item.done ? <CheckIcon /> : null}
                            </button>
                          </form>
                          <div className="row__text">
                            <div className="row__title">{item.activity || 'مذاكرة'}</div>
                            <div className="row__sub">
                              {dayLabel(item.date)}
                              {item.minutes ? ' · ' + item.minutes + ' دقيقة' : ''}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </section>
            );
          })}
          </div>

          <div className="desk-col desk-col--aside stack">
            <section className="section section--flush">
              <div className="section__head">
                <h2>ملخص</h2>
              </div>
              <div className="card">
                <div className="stats">
                  <div className="stat">
                    <div className="stat__n">{plans.length}</div>
                    <div className="stat__l">خطط</div>
                  </div>
                  <div className="stat">
                    <div className="stat__n">{totalItems}</div>
                    <div className="stat__l">بنود</div>
                  </div>
                  <div className="stat">
                    <div className="stat__n">{doneItems}</div>
                    <div className="stat__l">خلصت</div>
                  </div>
                </div>
                <p className="small mt-3">
                  الخطة بتتوزع على الأيام من محاضراتك. البنود اللي بتخلص بتتعلّم لوحدها.
                </p>
              </div>
            </section>
            <Link className="btn btn--secondary btn--block" href="/library">
              المكتبة
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
