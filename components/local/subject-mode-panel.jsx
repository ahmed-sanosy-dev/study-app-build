'use client';

// لوحة الوضع في شاشة مادة السيرفر: بتقول المادة على السيرفر ولا مختلطة،
// وبتسمح بتبديل الوضع، وفي الوضع المختلط بتوري المحاضرات اللي على الجهاز
// وبتسمح برفع محاضرة جديدة عليه من غير ما تروح للسيرفر.
import { useCallback, useEffect, useState } from 'react';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { setSubjectModeAction } from '../../app/subjects/actions';
import { listLocalSources, pageStats } from '../../lib/local/db.mjs';
import LocalUpload from './local-upload';
import { ChevronIcon, FileIcon } from '../icons';
import { lecturesCount } from '../../lib/count';

const MODE_LABEL = { server: 'على السيرفر', mixed: 'مختلط', local: 'على الجهاز' };

export default function SubjectModePanel({ subjectId, mode }) {
  const router = useRouter();
  const [current, setCurrent] = useState(mode || 'server');
  const [local, setLocal] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const rows = await listLocalSources(subjectId);
      const out = [];
      for (const row of rows) out.push({ ...row, stats: await pageStats(row.id) });
      setLocal(out);
    } catch {
      setLocal([]);
    }
  }, [subjectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function onMode(next) {
    setBusy('mode');
    setError('');
    try {
      const out = await setSubjectModeAction({ subjectId, mode: next });
      if (out?.error) {
        setError(out.error);
        return;
      }
      setCurrent(next);
      router.refresh();
    } catch (err) {
      setError('التبديل فشل: ' + (err?.message || String(err)));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="card stack" data-testid="subject-mode-panel">
      <div className="row row--flat">
        <span className="icon-circle icon-circle--sm icon-circle--plain">
          <FileIcon />
        </span>
        <div className="row__text">
          <div className="row__title">وضع المادة: {MODE_LABEL[current] || MODE_LABEL.server}</div>
          <div className="row__sub">
            {current === 'mixed'
              ? 'المحاضرات الجديدة تقدر تخليها على الجهاز، والقديمة زي ما هي على السيرفر.'
              : 'كل حاجة على Supabase. لو خليتها مختلطة، تقدر ترفع محاضرات على الجهاز بس.'}
          </div>
        </div>
      </div>

      <div className="stack--row">
        {current !== 'mixed' ? (
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            onClick={() => onMode('mixed')}
            disabled={busy === 'mode'}
            data-testid="mode-to-mixed"
          >
            خليها مختلطة
          </button>
        ) : (
          <button
            className="btn btn--ghost btn--sm"
            type="button"
            onClick={() => onMode('server')}
            disabled={busy === 'mode' || local.length > 0}
            data-testid="mode-to-server"
          >
            رجّعها سيرفر بالكامل
          </button>
        )}
        <button className="btn btn--ghost btn--sm" type="button" onClick={() => setOpen((value) => !value)}>
          {open ? 'اقفل الرفع المحلي' : 'ارفع محاضرة على الجهاز'}
        </button>
      </div>

      {current === 'mixed' && local.length ? (
        <div className="card card--flush" data-testid="mixed-local-list">
          <div className="caption" style={{ padding: '8px 12px' }}>
            {lecturesCount(local.length)} على الجهاز في المادة دي
          </div>
          {local.map((source) => (
            <Link key={source.id} className="row row--tap" href={'/local/sources/' + source.id}>
              <span className="icon-circle icon-circle--sm">
                <FileIcon />
              </span>
              <div className="row__text">
                <div className="row__title">{source.title}</div>
                <div className="row__sub">{pluralizeAr(source.stats.withText, 'صفحة واحدة', 'صفحتين', 'صفحات')} فيها نص · على الجهاز</div>
              </div>
              <span className="row__chev">
                <ChevronIcon />
              </span>
            </Link>
          ))}
        </div>
      ) : null}

      {open ? <LocalUpload subjectId={subjectId} onDone={load} /> : null}
      {error ? <span className="err">{error}</span> : null}
    </div>
  );
}
