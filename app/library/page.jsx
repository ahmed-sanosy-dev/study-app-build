import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam, listSubjectsScoped, listLibrarySources } from '../../lib/repo.mjs';
import { createSubjectAction } from '../subjects/actions';
import { AppShell } from '../../components/shell';
import { EmptyState, ErrorState, ScreenSkeleton } from '../../components/states';
import { ChevronIcon, FileIcon, LibraryIcon, PlusIcon, UploadIcon } from '../../components/icons';
import { statusOf } from '../../components/source-status';
import LocalLibrary from '../../components/local/local-library';
import { lecturesCount, pagesCount, subjectsCount } from '../../lib/count';

export const dynamic = 'force-dynamic';

export default async function LibraryPage({ searchParams }) {
  const search = (await searchParams) || {};
  const forced = ['loading', 'empty', 'error'].includes(search.state) ? search.state : null;
  const lib = search.lib === 'private' ? 'private' : 'team';

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { team: null, subjects: [], sources: [] };
    const subjects = await listSubjectsScoped({ userId: user.id, teamId: team.id, scope: lib });
    const sources = await listLibrarySources({ userId: user.id, teamId: team.id, scope: lib });
    return { team, subjects, sources };
  });

  if (!data) redirect('/login');
  const subjects = forced === 'empty' ? [] : data.subjects;
  const sources = forced === 'empty' ? [] : data.sources;

  return (
    <AppShell
      title="المكتبة"
      crumb={data.team ? data.team.name : 'من غير فريق'}
      action={
        <Link className="iconbtn" href="/upload" aria-label="رفع محاضرة">
          <PlusIcon />
        </Link>
      }
    >
      {forced === 'loading' ? (
        <ScreenSkeleton rows={4} />
      ) : forced === 'error' ? (
        <ErrorState line="مش قادرين نجيب موادك دلوقتي." retryHref="/library" />
      ) : (
        <div className="desk-grid desk-grid--form-first">
          <div className="desk-col desk-col--main stack">
            <div className="segmented" aria-label="المكتبة">
              <Link
                href="/library?lib=team"
                className={'segmented__item' + (lib === 'team' ? ' is-active' : '')}
                aria-current={lib === 'team' ? 'page' : undefined}
              >
                المشتركة
              </Link>
              <Link
                href="/library?lib=private"
                className={'segmented__item' + (lib === 'private' ? ' is-active' : '')}
                aria-current={lib === 'private' ? 'page' : undefined}
              >
                الخاصة
              </Link>
            </div>

            <LocalLibrary />

            <section className="section">
              <div className="section__head">
                <h2>المواد</h2>
                <span className="caption">{subjectsCount(subjects.length)}</span>
              </div>
              {subjects.length === 0 ? (
                <EmptyState
                  icon={<LibraryIcon />}
                  title={lib === 'private' ? 'مفيش مواد خاصة لسه' : 'مفيش مواد مشتركة لسه'}
                  line="ابدأ بمادة من الفورم اللي على الجنب، وبعدها ارفع أول محاضرة فيها."
                  action={
                    <Link className="btn btn--secondary btn--sm" href="#new-subject">
                      مادة جديدة
                    </Link>
                  }
                />
              ) : (
                <div className="card card--flush">
                  {subjects.map((subject) => (
                    <Link key={subject.id} className="row row--tap" href={'/subjects/' + subject.id}>
                      <span className="icon-circle icon-circle--sm icon-circle--plain">
                        <LibraryIcon />
                      </span>
                      <div className="row__text">
                        <div className="row__title">{subject.name}</div>
                        <div className="row__sub">{lecturesCount(subject.source_count || 0)}</div>
                      </div>
                      <div className="row__end">
                        <span className={'badge ' + (subject.scope === 'private' ? 'badge--private' : 'badge--shared')}>
                          {subject.scope === 'private' ? 'خاصة' : 'مشتركة'}
                        </span>
                        <span className="row__chev">
                          <ChevronIcon />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="section">
              <div className="section__head">
                <h2>المحاضرات</h2>
                <span className="caption">{lecturesCount(sources.length)}</span>
              </div>
              {sources.length === 0 ? (
                <EmptyState
                  icon={<FileIcon />}
                  title="مفيش محاضرات لسه"
                  line="ارفع PDF وهتلاقيه هنا بحالته: مرفوعة، بتتقرا، جاهزة، أو صور من غير نص."
                  action={
                    <Link className="btn btn--primary btn--sm" href="/upload">
                      ارفع محاضرة
                    </Link>
                  }
                />
              ) : (
                <div className="card card--flush">
                  {sources.map((source) => {
                    const status = statusOf(source.status, source.empty_pages);
                    return (
                      <Link key={source.id} className="row row--tap" href={'/sources/' + source.id}>
                        <span className="icon-circle icon-circle--sm">
                          <FileIcon />
                        </span>
                        <div className="row__text">
                          <div className="row__title">{source.title}</div>
                          <div className="row__sub">
                            {source.subject_name} · {pagesCount(source.page_count || 0)}
                          </div>
                        </div>
                        <div className="row__end">
                          <span className={'badge ' + status.badge}>{status.label}</span>
                          <span className="row__chev">
                            <ChevronIcon />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="desk-col desk-col--aside stack">
            <form action={createSubjectAction} className="card stack" id="new-subject">
              <div className="field">
                <label className="label" htmlFor="name">
                  مادة جديدة
                </label>
                <input className="input" id="name" name="name" placeholder="مثال: كيمياء عضوية" required />
              </div>
              <div className="field">
                <label className="label" htmlFor="scope">
                  المكتبة
                </label>
                <select className="input" id="scope" name="scope" defaultValue={lib}>
                  <option value="team">مشتركة مع الفريق</option>
                  <option value="private">خاصة بيا</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="mode">
                  الوضع
                </label>
                <select className="input" id="mode" name="mode" defaultValue="server">
                  <option value="server">على السيرفر (زي دلوقتي)</option>
                  <option value="mixed">مختلط: محاضرات على السيرفر ومحاضرات على الجهاز</option>
                </select>
              </div>
              <button className="btn btn--primary btn--block" type="submit">
                إضافة المادة
              </button>
              <p className="small">المادة بتجمع محاضراتها. المشتركة بتفتح لكل الفريق، والخاصة ليك لوحدك.</p>
            </form>

            <Link className="btn btn--secondary btn--block" href="/upload">
              <UploadIcon className="icon icon--sm" />
              ارفع محاضرة
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
