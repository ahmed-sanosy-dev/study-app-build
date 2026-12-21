'use client';

// شاشة محاضرة محلية: النص صفحة بصفحة، والاستكمال لو الاستخراج وقف،
// ونشر المحاضرة في المكتبة المشتركة (رفع مرة واحدة وبعدها بقت محاضرة سيرفر).
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getLocalSource, getLocalPages, pageStats, saveLocalArtifact, getLocalArtifact, listLocalArtifactLevels } from '../../lib/local/db.mjs';
import { readLocalAttempt, saveLocalAttempt } from '../../lib/local/progress.mjs';
import { extractLocalSource } from '../../lib/local/extract.mjs';
import { publishLocalSource } from '../../lib/local/server-sync.mjs';
import { AppShell } from '../shell';
import { StorageWarning } from './storage-warning';
import { QuizPanel } from '../generate/quiz-panel';
import { pagesCount } from '../../lib/count';

const STATUS = {
  uploaded: { label: 'مرفوعة', badge: 'badge--warn' },
  extracting: { label: 'بتتقرا', badge: 'badge--warn' },
  extracted: { label: 'جاهزة', badge: 'badge--ok' },
  ocr_needed: { label: 'صور بدون نص', badge: 'badge--warn' },
  failed: { label: 'فشلت', badge: 'badge--danger' },
};

export default function LocalLecture({ sourceId }) {
  const router = useRouter();
  const [source, setSource] = useState(null);
  const [pages, setPages] = useState([]);
  const [stats, setStats] = useState({ pages: 0, withText: 0, ocrPages: 0 });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  // ثابتين عشان اللوحة ما تعيدش التحميل في كل رندر
  const loadStoredFor = useCallback((level) => getLocalArtifact(sourceId, level), [sourceId]);
  const loadLevelsFor = useCallback(() => listLocalArtifactLevels(sourceId), [sourceId]);
  const saveStored = useCallback(
    (payload) => saveLocalArtifact({ sourceId, level: payload.level || 'standard', payload }),
    [sourceId],
  );

  const load = useCallback(async () => {
    const row = await getLocalSource(sourceId);
    if (!row) {
      setSource(null);
      setReady(true);
      return;
    }
    setSource(row);
    setPages(await getLocalPages(sourceId));
    setStats(await pageStats(sourceId));
    setReady(true);
  }, [sourceId]);

  useEffect(() => {
    load().catch((err) => {
      setError('قراءة المحاضرة فشلت: ' + (err?.message || String(err)));
      setReady(true);
    });
  }, [load]);

  async function onContinue() {
    setBusy('extract');
    setError('');
    try {
      const out = await extractLocalSource({ sourceId, onProgress: () => {} });
      await load();
      if (!out.ok && out.stopped) setNote('وقفنا عند صفحة ' + out.cursor + ' من ' + out.total + '. دوس تاني عشان نكمل.');
    } catch (err) {
      setError('الاستكمال فشل: ' + (err?.message || String(err)));
    } finally {
      setBusy('');
    }
  }

  async function onPublish() {
    setBusy('publish');
    setError('');
    try {
      const out = await publishLocalSource({ sourceId, subjectName: source?.title || 'محاضرات من الجهاز', scope: 'team' });
      if (!out.ok) {
        setError(out.error || 'النشر فشل.');
        return;
      }
      router.push('/sources/' + out.serverSourceId);
    } catch (err) {
      setError('النشر فشل: ' + (err?.message || String(err)));
    } finally {
      setBusy('');
    }
  }

  if (!ready) {
    return (
      <AppShell title="محاضرة محلية" crumb="على الجهاز" back="/library">
        <p className="small">بيتحمّل…</p>
      </AppShell>
    );
  }

  if (!source) {
    return (
      <AppShell title="محاضرة محلية" crumb="على الجهاز" back="/library">
        <div className="card">
          <div className="row__title">المحاضرة دي مش على الجهاز</div>
          <p className="small mt-3">يمكن اتمسحت أو اترفعت للسيرفر.</p>
        </div>
      </AppShell>
    );
  }

  const status = STATUS[source.status] || STATUS.uploaded;
  const incomplete = (source.cursor || 0) < (source.pageCount || 0);

  return (
    <AppShell
      title={source.title}
      crumb="على الجهاز"
      back={'/local/subjects/' + source.subjectId}
      action={<span className={'badge ' + status.badge}>{status.label}</span>}
    >
      <div className="desk-grid">
        <div className="desk-col desk-col--main stack">
          {stats.withText ? (
            <QuizPanel
              mode="local"
              sourceId={sourceId}
              title={source.title}
              pages={pages.map((page) => ({ number: page.number, text: page.text }))}
              loadLocalStored={loadStoredFor}
              loadLocalLevels={loadLevelsFor}
              onStored={saveStored}
              loadAttempt={(level) => readLocalAttempt({ sourceId, level }).then((out) => out?.attempt || null)}
              saveAttempt={({ answers, level, questions }) => saveLocalAttempt({ sourceId, level, questions, answers })}
              pageHref={(page) => '/local/sources/' + sourceId + '#page-' + page}
            />
          ) : null}
          <section className="section section--flush">
            <div className="section__head">
              <h2>النص</h2>
              <span className="caption">
                {pagesCount(source.pageCount || 0)} · {stats.withText} فيها نص
                {stats.ocrPages ? ' · ' + stats.ocrPages + ' بالقراءة من صور' : ''}
              </span>
            </div>
            {pages.length === 0 ? (
              <div className="card">
                <div className="row__title">لسه مفيش نص</div>
                <p className="small mt-3">دوس «اقرا الصفحات» عشان نبدأ.</p>
              </div>
            ) : (
              <div className="stack">
                {pages.map((page) => (
                  <div className="card page-anchor" id={'page-' + page.number} key={page.number} data-testid="local-page">
                    <div className="caption">صفحة {page.number}</div>
                    <p className="body mt-2" dir="auto">
                      {page.text && page.text.trim().length ? page.text : 'مفيش نص في الصفحة دي، صور بس.'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="desk-col desk-col--aside stack">
          {incomplete ? (
            <button
              className="btn btn--primary btn--block"
              type="button"
              onClick={onContinue}
              disabled={busy === 'extract'}
              data-testid="local-lecture-continue"
            >
              {busy === 'extract' ? 'بتتقرا…' : 'اقرا الصفحات'}
            </button>
          ) : null}
          <div className="card stack">
            <div className="row__title">انشرها في المكتبة المشتركة</div>
            <p className="small">بيرفع الملف والنص مرة واحدة، وبعدها المحاضرة بقت محاضرة سيرفر عادية.</p>
            <button
              className="btn btn--secondary btn--block"
              type="button"
              onClick={onPublish}
              disabled={busy === 'publish' || !stats.withText}
              data-testid="publish-local"
            >
              {busy === 'publish' ? 'بيتنشر…' : 'انشر في المشتركة'}
            </button>
          </div>
          <StorageWarning />
          {error ? <span className="err">{error}</span> : null}
          {note ? <span className="hint">{note}</span> : null}
          <Link className="btn btn--ghost btn--block" href="/local/backup">
            تصدير واستيراد المكتبة
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
