import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../../lib/auth.mjs';
import { myTeam, getSubject, listSources } from '../../../lib/repo.mjs';
import { AppShell } from '../../../components/shell';
import { EmptyState, ErrorState, ScreenSkeleton } from '../../../components/states';
import { ChevronIcon, FileIcon, UploadIcon } from '../../../components/icons';
import { statusOf } from '../../../components/source-status';
import SubjectModePanel from '../../../components/local/subject-mode-panel';
import { lecturesCount, pagesCount } from '../../../lib/count';

export const dynamic = 'force-dynamic';

export default async function SubjectPage({ params, searchParams }) {
  const { id } = await params;
  const search = (await searchParams) || {};
  const forced = ['loading', 'empty', 'error'].includes(search.state) ? search.state : null;

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return null;
    const subject = await getSubject({ userId: user.id, teamId: team.id, id });
    if (!subject) return null;
    const sources = await listSources({ userId: user.id, subjectId: subject.id });
    return { subject, sources };
  });

  if (!data) redirect('/library');

  const { subject } = data;
  const sources = forced === 'empty' ? [] : data.sources;

  return (
    <AppShell
      title={subject.name}
      crumb="المكتبة"
      back="/library"
      action={
        <span className={'badge ' + (subject.scope === 'private' ? 'badge--private' : 'badge--shared')}>
          {subject.scope === 'private' ? 'خاصة' : 'مشتركة'}
        </span>
      }
    >
      {forced === 'loading' ? (
        <ScreenSkeleton rows={3} />
      ) : forced === 'error' ? (
        <ErrorState line="مش قادرين نجيب محاضرات المادة دي." retryHref={'/subjects/' + subject.id} />
      ) : (
        <div className="desk-grid">
          <div className="desk-col desk-col--main stack">
            <section className="section section--flush">
              <div className="section__head">
                <h2>المحاضرات</h2>
                <span className="caption">{lecturesCount(sources.length)}</span>
              </div>
              {sources.length === 0 ? (
                <EmptyState
                  icon={<FileIcon />}
                  title="مفيش محاضرات في المادة دي"
                  line="ارفع أول PDF، والنص هيطلع صفحة بصفحة."
                  action={
                    <Link className="btn btn--primary btn--sm" href={'/upload?subject=' + subject.id}>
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
                            {pagesCount(source.page_count || 0)}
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
            <SubjectModePanel subjectId={subject.id} mode={subject.mode || 'server'} />
            <Link className="btn btn--primary btn--block" href={'/upload?subject=' + subject.id}>
              <UploadIcon className="icon icon--sm" />
              ارفع محاضرة
            </Link>
            <div className="card">
              <div className="row__title">{subject.name}</div>
              <p className="small mt-3">
                {lecturesCount(sources.length)} في المادة دي، و{subject.scope === 'private' ? 'خاصة بيك لوحدك' : 'مشتركة مع الفريق'}.
              </p>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
