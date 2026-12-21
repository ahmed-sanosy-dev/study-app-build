import { redirect } from 'next/navigation';
import { pluralizeAr } from '../../../lib/ar.mjs';
import Link from 'next/link';
import { withUser } from '../../../lib/auth.mjs';
import { myTeam, getSource, listSourcePages } from '../../../lib/repo.mjs';
import { signedUrl } from '../../../lib/storage.mjs';
import { AppShell } from '../../../components/shell';
import { EmptyState, ErrorState, ScreenSkeleton } from '../../../components/states';
import { AlertIcon, FileIcon, LibraryIcon } from '../../../components/icons';
import { statusOf } from '../../../components/source-status';
import { pagesCount } from '../../../lib/count';
import { extractFormAction, ocrFormAction, moveSourceAction, copySourceAction, deleteSourceAction, secondPassFormAction } from '../actions';
import { QuizPanel } from '../../../components/generate/quiz-panel';
import { FlashcardsPanel } from '../../../components/generate/flashcards-panel';
import { EssayPanel } from '../../../components/generate/essay-panel';
import { ShareText } from '../../../components/share-text';
import { MindmapPanel } from '../../../components/generate/mindmap-panel';
import { GenerateHub } from '../../../components/generate/generate-hub';
import { DriveExport } from '../../../components/drive-export';
import { readMindmap } from '../../../lib/mindmap.mjs';
import { query } from '../../../lib/db.mjs';
import { readEssays } from '../../../lib/essay.mjs';
import { readCards } from '../../../lib/flashcards.mjs';
import { keysFromEnv } from '../../../lib/models/chain.mjs';

export const dynamic = 'force-dynamic';

export default async function SourcePage({ params, searchParams }) {
  const { id } = await params;
  const search = (await searchParams) || {};
  const forced = ['loading', 'empty', 'error'].includes(search.state) ? search.state : null;

  const data = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return null;
    const source = await getSource({ userId: user.id, teamId: team.id, id });
    if (!source) return null;
    const pages = await listSourcePages({ sourceId: source.id });
    const flashcards = await readCards({ sourceId: source.id }).catch(() => ({ cards: [] }));
    const essays = await readEssays({ sourceId: source.id }).catch(() => ({ questions: [] }));
    const mindmap = await readMindmap({ sourceId: source.id }).catch(() => ({ root: '', branches: [] }));
    const quizRows = await query("select 1 from artifacts where source_id = $1 and kind = 'quiz' and status = 'done' limit 1", [source.id]).catch(() => []);
    const hasQuiz = quizRows.length > 0;
    let fileUrl = null;
    if (source.storage_path) {
      try {
        fileUrl = await signedUrl(source.storage_path, 300);
      } catch {
        fileUrl = null;
      }
    }
    return { source, pages, fileUrl, flashcards, essays, mindmap, hasQuiz };
  });

  if (!data) redirect('/library');

  const { source, fileUrl, flashcards, essays, mindmap, hasQuiz } = data;
  const envKeys = keysFromEnv();
  const hasKey = !!(envKeys.gemini || envKeys.groq);
  const status = statusOf(source.status, source.empty_pages);
  const pages = forced === 'empty' ? [] : data.pages;
  const textPages = pages.filter((p) => (p.text || '').trim().length >= 40);
  // النص اللي بيتنسخ/بيتشارك: عنوان المحاضرة وبعدين نص كل صفحة بالترتيب.
  const lectureText = [source.title, ...textPages.map((p) => String(p.text || '').trim()).filter(Boolean)].join('\n\n');
  const emptyPages = pages.filter((p) => (p.text || '').trim().length < 40).map((p) => p.number);
  const reviewPages = pages.filter((p) => p.needs_review).map((p) => p.number);
  // مؤشر القراءة محفوظ على المحاضرة، فالتقدم بيبان حتى لو الدالة قطعت
  const totalPages = source.page_count || pages.length;
  const readPages = Math.min(source.ocr_cursor || 0, totalPages);
  const remainingPages = Math.max(totalPages - readPages, 0);
  const readPct = totalPages ? Math.round((readPages / totalPages) * 100) : 0;

  return (
    <AppShell
      title={source.title}
      crumb={source.subject_name}
      back={'/subjects/' + source.subject_id}
      action={<span className={'badge ' + status.badge}>{status.label}</span>}
    >
      {forced === 'loading' ? (
        <ScreenSkeleton rows={4} />
      ) : forced === 'error' ? (
        <ErrorState line="مش قادرين نفتح المحاضرة دي." retryHref={'/sources/' + source.id} />
      ) : (
        <div className="desk-grid">
          <div className="desk-col desk-col--main stack">
            {textPages.length ? (
              <ShareText title={source.title} text={lectureText} />
            ) : null}
            {textPages.length ? (
              <section className="card stack">
                <div className="card__head">
                  <h2>تصدير</h2>
                  <span className="caption">مستند في درايف</span>
                </div>
                <DriveExport sourceId={source.id} />
              </section>
            ) : null}
            {textPages.length ? (
              <GenerateHub
                auto={typeof search.gen === 'string' ? search.gen : null}
                status={{
                  quiz: hasQuiz,
                  flashcards: flashcards.cards.length > 0,
                  essay: essays.questions.length > 0,
                  mindmap: mindmap.branches.length > 0,
                }}
              />
            ) : null}
            <div id="panel-quiz" />
            {textPages.length ? <QuizPanel sourceId={source.id} title={source.title} /> : null}
            <div id="panel-flashcards" />
            {textPages.length ? (
              <FlashcardsPanel sourceId={source.id} initialCards={flashcards.cards} hasKey={hasKey} />
            ) : null}
            <div id="panel-essay" />
            {textPages.length ? (
              <EssayPanel sourceId={source.id} initialQuestions={essays.questions} hasKey={hasKey} />
            ) : null}
            <div id="panel-mindmap" />
            {textPages.length ? (
              <MindmapPanel sourceId={source.id} initialMap={mindmap} hasKey={hasKey} />
            ) : null}

            {reviewPages.length ? (
              <div className="card card--tint" data-testid="second-pass-card">
                <div className="row__text">
                  <div className="row__title">صفحات محتاجة مراجعة</div>
                  <div className="row__sub">
                    {pluralizeAr(reviewPages.length, 'صفحة واحدة', 'صفحتين', 'صفحات')} قراها المحرّك بثقة واطية. القراءة التانية بتعيدها بموديل، والنص القديم بيفضل لو الحصة خلصت.
                  </div>
                </div>
                <form action={secondPassFormAction} className="mt-3">
                  <input type="hidden" name="source_id" value={source.id} />
                  <button className="btn btn--secondary btn--sm" type="submit" data-testid="second-pass-run">
                    اقرا الصفحات دي تاني
                  </button>
                </form>
              </div>
            ) : null}
            {source.status === 'failed' ? (
              <div className="card">
                <div className="empty">
                  <span className="icon-circle icon-circle--lg">
                    <AlertIcon />
                  </span>
                  <div className="empty__title">الملف مش مقروء</div>
                  <div className="empty__line">
                    الملف مش PDF سليم أو محمي بكلمة سر، فمفيش نص اتخزن منه. ارفع نسخة تانية أو جرب تاني.
                  </div>
                  <form action={extractFormAction}>
                    <input type="hidden" name="source_id" value={source.id} />
                    <button className="btn btn--secondary btn--sm" type="submit">
                      جرب تاني
                    </button>
                  </form>
                </div>
              </div>
            ) : null}

            {source.status === 'uploaded' || (source.status === 'extracting' && readPages === 0) ? (
              <div className="card">
                <div className="empty">
                  <span className="icon-circle icon-circle--lg">
                    <FileIcon />
                  </span>
                  <div className="empty__title">
                    {source.status === 'extracting' ? 'النص بيتستخرج' : 'لسه متستخرجش'}
                  </div>
                  <div className="empty__line">
                    الملف وصل التخزين. بنقرا الصفحات واحدة واحدة وبنخزّن نص كل صفحة.
                  </div>
                  <form action={extractFormAction}>
                    <input type="hidden" name="source_id" value={source.id} />
                    <button className="btn btn--primary btn--sm" type="submit">
                      استخرج النص
                    </button>
                  </form>
                </div>
              </div>
            ) : null}

            {search.ocr === 'stopped' ? (
              <div className="card card--tint">
                <div className="row row--flat">
                  <span className="icon-circle icon-circle--sm">
                    <AlertIcon />
                  </span>
                  <div className="row__text">
                    <div className="row__title">وقفت، دوس تاني</div>
                    <div className="row__sub">
                      القراءة اتوقفت قبل ما تخلص. اللي اتقرا محفوظ، والضغطة الجاية بتكمّل من بعده.
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {source.status === 'ocr_needed' || (source.status === 'extracting' && readPages > 0) ? (
              <div className="card card--tint">
                <div className="row row--flat">
                  <span className="icon-circle icon-circle--sm">
                    <AlertIcon />
                  </span>
                  <div className="row__text">
                    <div className="row__title">الصفحات دي صور، مفيش نص فيها</div>
                    <div className="row__sub">
                      {readPages === 0
                        ? pagesCount(totalPages) + ' محتاجة تتقرا صورة صورة. ابدأ القراءة وهتلاقي التقدم هنا.'
                        : 'قرينا ' +
                          readPages +
                          ' من ' +
                          totalPages +
                          (remainingPages === 0 ? '، وخلصنا. اضغط اقرا تاني لو في صفحات لسه من غير نص.' : '، وفاضل ' + remainingPages + '.')}
                    </div>
                  </div>
                </div>
                <div className="progress mt-3">
                  <i style={{ inlineSize: readPct + '%' }} />
                </div>
                <form action={ocrFormAction} className="mt-3">
                  <input type="hidden" name="source_id" value={source.id} />
                  <button className="btn btn--primary btn--sm" type="submit">
                    {readPages === 0 ? 'اقرا الصفحات' : remainingPages === 0 ? 'اقرا تاني' : 'كمّل القراءة'}
                  </button>
                </form>
              </div>
            ) : null}

            {pages.length === 0 && source.status !== 'failed' && source.status !== 'ocr_needed' && !(source.status === 'extracting' && readPages > 0) ? (
              <EmptyState
                icon={<FileIcon />}
                title="مفيش صفحات متخزنة"
                line="لسه الاستخراج ما اشتغلش على المحاضرة دي."
              />
            ) : null}

            {pages.length > 0 ? (
              <section className="section section--flush">
                <div className="section__head">
                  <h2>الصفحات</h2>
                  <span className="caption">
                    {pagesCount(pages.length)} · {textPages.length ? textPages.length + ' فيها نص' : 'مفيش نص'}
                    {emptyPages.length
                      ? ' · ' + (emptyPages.length === pages.length ? 'كلها صور' : pagesCount(emptyPages.length) + ' صور')
                      : ''}
                  </span>
                </div>
                <div className="card card--flush">
                  {pages.map((page) => {
                    const hasText = (page.text || '').trim().length >= 40;
                    return (
                      <div className="row row--flat page-anchor" id={'page-' + page.number} key={page.number}>
                        <span className="icon-circle icon-circle--sm icon-circle--plain">
                          <FileIcon />
                        </span>
                        <div className="row__text">
                          <div className="row__title">صفحة {page.number}</div>
                          <div className="row__sub">
                            {hasText ? page.text.slice(0, 140) : 'مفيش نص في الصفحة دي، صور بس'}
                          </div>
                        </div>
                        <span className={'badge ' + (hasText ? 'badge--ok' : 'badge--warn')}>
                          {hasText ? 'نص' : 'بدون نص'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </div>

          <div className="desk-col desk-col--aside stack">
            <div className="card">
              <div className="row row--flat">
                <span className="icon-circle icon-circle--sm">
                  <FileIcon />
                </span>
                <div className="row__text">
                  <div className="row__title">{source.title}</div>
                  <div className="row__sub">
                    <bdi>{source.subject_name}</bdi> · {pagesCount(source.page_count || 0)}
                  </div>
                </div>
              </div>
              <p className="small mt-3">
                الحالة: {status.label} · {source.scope === 'private' ? 'المكتبة الخاصة' : 'المكتبة المشتركة'}
              </p>
              {fileUrl ? (
                <a className="btn btn--secondary btn--block mt-3" href={fileUrl} target="_blank" rel="noreferrer">
                  افتح الملف
                </a>
              ) : null}
            </div>

            <div className="card stack">
              <div className="row__title">النقل بين المكتبتين</div>
              <form action={moveSourceAction}>
                <input type="hidden" name="source_id" value={source.id} />
                <input type="hidden" name="scope" value={source.scope === 'private' ? 'team' : 'private'} />
                <button className="btn btn--secondary btn--block btn--sm" type="submit">
                  {source.scope === 'private' ? 'انقلها للمشتركة' : 'انقلها للخاصة'}
                </button>
              </form>
              <form action={copySourceAction}>
                <input type="hidden" name="source_id" value={source.id} />
                <input type="hidden" name="scope" value={source.scope === 'private' ? 'team' : 'private'} />
                <button className="btn btn--secondary btn--block btn--sm" type="submit">
                  {source.scope === 'private' ? 'نسخة في المشتركة' : 'نسخة في الخاصة'}
                </button>
              </form>
              <p className="small">النقل بيغيّر مكتبة المحاضرة نفسها. النسخة بتخلي الأصل زي ما هو.</p>
            </div>

            <div className="card">
              <div className="row__title">حذف</div>
              <p className="small mt-2">الحذف بيشيل الصفحات والمقاطع المستخرجة منها، والملف من التخزين لما مفيش حاجة تانية بتعتمد عليه.</p>
              <form action={deleteSourceAction}>
                <input type="hidden" name="source_id" value={source.id} />
                <button className="btn btn--danger btn--block btn--sm mt-3" type="submit">
                  احذف المحاضرة
                </button>
              </form>
            </div>

            <Link className="btn btn--secondary btn--block" href="/library">
              <LibraryIcon className="icon icon--sm" />
              المكتبة
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
