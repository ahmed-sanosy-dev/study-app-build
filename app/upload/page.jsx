import { redirect } from 'next/navigation';
import Link from 'next/link';
import { withUser } from '../../lib/auth.mjs';
import { myTeam, listSubjects, getSubject } from '../../lib/repo.mjs';
import { AppShell } from '../../components/shell';
import UploadForm from '../../components/upload-form';
import { EmptyState, ErrorState, ScreenSkeleton } from '../../components/states';
import { ChevronIcon, FileIcon, LibraryIcon, UploadIcon } from '../../components/icons';
import { lecturesCount, subjectsCount } from '../../lib/count';

export const dynamic = 'force-dynamic';

export default async function UploadPage({ searchParams }) {
  const search = (await searchParams) || {};
  const forced = ['loading', 'empty', 'error'].includes(search.state) ? search.state : null;
  const wanted = search.subject ? String(search.subject) : '';

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { team: null, subjects: [], subject: null };
    const subjects = await listSubjects({ userId: user.id, teamId: team.id });
    const subject = wanted ? await getSubject({ userId: user.id, teamId: team.id, id: wanted }) : null;
    return { team, subjects, subject };
  });

  if (!data) redirect('/login');
  const subjects = forced === 'empty' ? [] : data.subjects;
  const subject = forced === 'empty' ? null : data.subject;

  return (
    <AppShell title="رفع محاضرة" crumb="المكتبة" back={subject ? '/subjects/' + subject.id : '/library'}>
      {forced === 'loading' ? (
        <ScreenSkeleton rows={3} />
      ) : forced === 'error' ? (
        <ErrorState line="مش قادرين نجهز شاشة الرفع دلوقتي." retryHref="/upload" />
      ) : (
        <div className="desk-grid">
          <div className="desk-col desk-col--main stack">
            {subjects.length === 0 ? (
              <EmptyState
                icon={<LibraryIcon />}
                title="مفيش مواد ترفع فيها"
                line="اعمل مادة الأول من المكتبة، وبعدها ارفع أول PDF."
                action={
                  <Link className="btn btn--primary btn--sm" href="/library">
                    المكتبة
                  </Link>
                }
              />
            ) : !subject ? (
              <section className="section section--flush">
                <div className="section__head">
                  <h2>اختار المادة</h2>
                  <span className="caption">{subjectsCount(subjects.length)}</span>
                </div>
                <div className="card card--flush">
                  {subjects.map((row) => (
                    <Link key={row.id} className="row row--tap" href={'/upload?subject=' + row.id}>
                      <span className="icon-circle icon-circle--sm icon-circle--plain">
                        <LibraryIcon />
                      </span>
                      <div className="row__text">
                        <div className="row__title">{row.name}</div>
                        <div className="row__sub">{lecturesCount(row.source_count || 0)}</div>
                      </div>
                      <span className="row__chev">
                        <ChevronIcon />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ) : (
              <section className="section section--flush">
                <div className="section__head">
                  <h2>الملف</h2>
                  <span className="caption">{subject.name}</span>
                </div>
                <UploadForm subjectId={subject.id} />
              </section>
            )}
          </div>

          <div className="desk-col desk-col--aside stack">
            <div className="card">
              <div className="row row--flat">
                <span className="icon-circle icon-circle--sm">
                  <UploadIcon />
                </span>
                <div className="row__text">
                  <div className="row__title">رفع مباشر للتخزين</div>
                  <div className="row__sub">الملف بيروح من المتصفح للتخزين برابط موقّع، وبعدها النص بيتستخرج على السيرفر.</div>
                </div>
              </div>
              <p className="small mt-3">أقصى حجم 50 ميجا، وPDF بس. نفس الملف لو اترفع تاني مش بيتخزن مرتين.</p>
            </div>
            {subject ? (
              <Link className="btn btn--secondary btn--block" href={'/subjects/' + subject.id}>
                <FileIcon className="icon icon--sm" />
                محاضرات {subject.name}
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </AppShell>
  );
}
