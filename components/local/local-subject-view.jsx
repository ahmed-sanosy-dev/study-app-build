'use client';

// شاشة مادة محلية: محاضراتها، رفع، تبديل الوضع لسيرفر، ومسح المادة.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  getLocalSubject,
  listLocalSources,
  deleteLocalSubject,
  pageStats,
} from '../../lib/local/db.mjs';
import { deletePdf } from '../../lib/local/opfs.mjs';
import { switchSubjectToServer } from '../../lib/local/server-sync.mjs';
import { AppShell } from '../shell';
import { ChevronIcon, FileIcon } from '../icons';
import { StorageWarning } from './storage-warning';
import LocalUpload from './local-upload';
import { lecturesCount, pagesCount } from '../../lib/count';

const STATUS = {
  uploaded: { label: 'مرفوعة', badge: 'badge--warn' },
  extracting: { label: 'بتتقرا', badge: 'badge--warn' },
  extracted: { label: 'جاهزة', badge: 'badge--ok' },
  ocr_needed: { label: 'صور بدون نص', badge: 'badge--warn' },
  failed: { label: 'فشلت', badge: 'badge--danger' },
};

export default function LocalSubjectView({ subjectId }) {
  const router = useRouter();
  const [subject, setSubject] = useState(null);
  const [sources, setSources] = useState([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    const row = await getLocalSubject(subjectId);
    if (!row) {
      setSubject(null);
      setReady(true);
      return;
    }
    const list = await listLocalSources(subjectId);
    const withStats = [];
    for (const source of list) {
      const stats = await pageStats(source.id);
      withStats.push({ ...source, stats });
    }
    setSubject(row);
    setSources(withStats);
    setReady(true);
  }, [subjectId]);

  useEffect(() => {
    load().catch((err) => {
      setError('قراءة المادة فشلت: ' + (err?.message || String(err)));
      setReady(true);
    });
  }, [load]);

  async function onSwitch() {
    setBusy('switch');
    setError('');
    setNote('');
    try {
      const out = await switchSubjectToServer({
        subjectId,
        onProgress: (row) => setNote('بنرفع ' + row.index + ' من ' + row.total + ': ' + row.title),
      });
      if (!out.ok) {
        setError(out.error || 'التحويل فشل.');
        await load();
        return;
      }
      router.push('/subjects/' + out.subjectId);
    } catch (err) {
      setError('التحويل فشل: ' + (err?.message || String(err)));
    } finally {
      setBusy('');
    }
  }

  async function onDelete() {
    setBusy('delete');
    try {
      for (const source of sources) await deletePdf(source.id);
      await deleteLocalSubject(subjectId);
      router.push('/library');
    } catch (err) {
      setError('المسح فشل: ' + (err?.message || String(err)));
      setBusy('');
    }
  }

  if (!ready) {
    return (
      <AppShell title="مادة على الجهاز" crumb="المكتبة" back="/library">
        <p className="small">بيتحمّل…</p>
      </AppShell>
    );
  }

  if (!subject) {
    return (
      <AppShell title="مادة على الجهاز" crumb="المكتبة" back="/library">
        <div className="card">
          <div className="row__title">المادة دي مش على الجهاز</div>
          <p className="small mt-3">يمكن اتمسحت، أو إنك على جهاز تاني. المكتبة المحلية مالهاش نسخة على السيرفر.</p>
          <Link className="btn btn--secondary btn--sm mt-3" href="/library">
            المكتبة
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={subject.name}
      crumb="على الجهاز"
      back="/library"
      action={<span className="badge badge--warn">على الجهاز</span>}
    >
      <div className="desk-grid">
        <div className="desk-col desk-col--main stack">
          <section className="section section--flush">
            <div className="section__head">
              <h2>المحاضرات</h2>
              <span className="caption">{lecturesCount(sources.length)}</span>
            </div>
            {sources.length === 0 ? (
              <div className="card">
                <div className="row__title">مفيش محاضرات لسه</div>
                <p className="small mt-3">ارفع أول PDF من الفورم اللي تحت. الملف والنص بيفضلوا على الجهاز.</p>
              </div>
            ) : (
              <div className="card card--flush" data-testid="local-source-list">
                {sources.map((source) => {
                  const status = STATUS[source.status] || STATUS.uploaded;
                  return (
                    <Link
                      key={source.id}
                      className="row row--tap"
                      href={'/local/sources/' + source.id}
                      data-testid="local-source-row"
                    >
                      <span className="icon-circle icon-circle--sm">
                        <FileIcon />
                      </span>
                      <div className="row__text">
                        <div className="row__title">{source.title}</div>
                        <div className="row__sub">
                          {pagesCount(source.pageCount || source.stats.pages || 0)} · {source.stats.withText} فيها نص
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

          <section className="section section--flush">
            <div className="section__head">
              <h2>رفع</h2>
            </div>
            <LocalUpload subjectId={subjectId} onDone={load} />
          </section>

          {error ? <span className="err" data-testid="local-subject-error">{error}</span> : null}
          {note ? <span className="hint">{note}</span> : null}
        </div>

        <div className="desk-col desk-col--aside stack">
          <StorageWarning />
          <div className="card stack">
            <div className="row__title">حوّلها للسيرفر</div>
            <p className="small">
              الملف والنص بيترفعوا مرة واحدة، وبعدها المادة بقت مادة سيرفر عادية، والمكتبة المحلية بتتشال من الجهاز.
            </p>
            <button
              className="btn btn--primary btn--block"
              type="button"
              onClick={onSwitch}
              disabled={busy === 'switch' || sources.length === 0}
              data-testid="switch-to-server"
            >
              {busy === 'switch' ? 'بيترفع…' : 'حوّل المادة للسيرفر'}
            </button>
          </div>
          <button
            className="btn btn--danger btn--block"
            type="button"
            onClick={onDelete}
            disabled={busy === 'delete'}
            data-testid="delete-local-subject"
          >
            امسح المادة من الجهاز
          </button>
          <Link className="btn btn--secondary btn--block" href="/local/backup">
            تصدير واستيراد المكتبة
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
