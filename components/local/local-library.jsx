'use client';

// قسم «المكتبة على الجهاز» في شاشة المكتبة: المواد المحلية، إنشاء مادة محلية،
// والتصدير والاستيراد، وتحذير التخزين. كل ده في المتصفح، مفيش صفوف على السيرفر.
import { useCallback, useEffect, useState } from 'react';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';
import { listLocalSubjects, createLocalSubject, localCounts } from '../../lib/local/db.mjs';
import { buildBackup, restoreBackup } from '../../lib/local/backup.mjs';
import { persistStorage } from '../../lib/local/opfs.mjs';
import { StorageWarning } from './storage-warning';
import { ChevronIcon, FileIcon, LibraryIcon, PlusIcon } from '../icons';
import { lecturesCount } from '../../lib/count';

const PERSIST_KEY = 'thakir:persist-asked';
const EXPORT_KEY = 'thakir:last-export';

function human(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' كيلو';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' ميجا';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' جيجا';
}

export default function LocalLibrary() {
  const [subjects, setSubjects] = useState([]);
  const [counts, setCounts] = useState(null);
  const [storage, setStorage] = useState(null);
  const [lastExport, setLastExport] = useState(null);
  const [name, setName] = useState('');
  const [scope, setScope] = useState('private');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    try {
      const [rows, totals] = await Promise.all([listLocalSubjects(), localCounts()]);
      setSubjects(rows);
      setCounts(totals);
    } catch (err) {
      setError('قراءة المكتبة المحلية فشلت: ' + (err?.message || String(err)));
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      await load();
      try {
        if (!window.localStorage.getItem(PERSIST_KEY)) {
          window.localStorage.setItem(PERSIST_KEY, new Date().toISOString());
        }
        // أول استخدام للوضع المحلي: بنطلب تخزين مستقر
        const out = await persistStorage();
        if (alive) setStorage(out);
        if (alive) setLastExport(window.localStorage.getItem(EXPORT_KEY));
      } catch {
        /* المتصفح رفض أو مالوش دعم: التحذير بيقول الحقيقة */
      }
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  async function onCreate(event) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('اكتب اسم المادة الأول.');
      return;
    }
    setBusy('create');
    setError('');
    setNote('');
    try {
      const subject = await createLocalSubject({ name: clean, scope });
      setName('');
      await load();
      setNote('المادة «' + subject.name + '» بقت على الجهاز، ومفيش ليها صف على السيرفر.');
    } catch (err) {
      setError('إنشاء المادة فشل: ' + (err?.message || String(err)));
    } finally {
      setBusy('');
    }
  }

  async function onExport() {
    setBusy('export');
    setError('');
    setNote('');
    try {
      const { bytes, filename, manifest, missing } = await buildBackup();
      const blob = new Blob([bytes], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 8000);
      const stamp = new Date().toISOString();
      window.localStorage.setItem(EXPORT_KEY, stamp);
      setLastExport(stamp);
      setNote(
        'صدّرنا ' +
          filename +
          ' فيه ' +
          manifest.counts.sources +
          ' محاضرة و' +
          manifest.counts.pages +
          ' صفحة' +
          (missing.length ? '، و' + missing.length + ' ملف مش موجود على الجهاز.' : '.')
      );
    } catch (err) {
      setError('التصدير فشل: ' + (err?.message || String(err)));
    } finally {
      setBusy('');
    }
  }

  async function onImport(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setBusy('import');
    setError('');
    setNote('');
    try {
      const out = await restoreBackup(await file.arrayBuffer());
      await load();
      setNote(
        'اتسترجعت ' + out.subjects + ' مادة و' + out.sources + ' محاضرة و' + out.pages + ' صفحة، و' + out.files + ' ملف PDF.'
      );
    } catch (err) {
      setError('الاستيراد فشل: ' + (err?.message || String(err)));
    } finally {
      event.target.value = '';
      setBusy('');
    }
  }

  return (
    <section className="section" data-testid="local-library">
      <div className="section__head">
        <h2>على الجهاز</h2>
        <span className="caption">
          {counts ? counts.subjects + ' مادة · ' + counts.sources + ' محاضرة' : 'بيتحمّل المكتبة المحلية…'}
        </span>
      </div>

      <div className="stack">
        <StorageWarning />

        {storage ? (
          <p className="small" data-testid="storage-state">
            {storage.persisted
              ? 'التخزين مستقر: المتصفح وعد إنه مايمسحش بيانات المكتبة لوحده.'
              : storage.supported
                ? 'المتصفح مادّاش وعد بالتخزين المستقر، فممكن يمسح البيانات لو ضغط الجهاز. صدّر نسخة.'
                : 'المتصفح ده مالوش تخزين مستقر.'}
            {storage.quota ? ' مستخدم ' + human(storage.usage || 0) + ' من ' + human(storage.quota) + '.' : ''}
            {lastExport ? ' آخر تصدير: ' + new Date(lastExport).toLocaleString('ar-EG') + '.' : ' لسه مافيش تصدير.'}
          </p>
        ) : null}

        {ready && subjects.length === 0 ? (
          <div className="card" data-testid="local-empty">
            <div className="row__title">مفيش مواد على الجهاز لسه</div>
            <p className="small mt-3">اعمل مادة محلية، وبعدها ارفع فيها PDF. النص بيتقرا هنا في المتصفح.</p>
          </div>
        ) : null}

        {subjects.length ? (
          <div className="card card--flush" data-testid="local-subjects">
            {subjects.map((subject) => (
              <Link
                key={subject.id}
                className="row row--tap"
                href={'/local/subjects/' + subject.id}
                data-testid="local-subject-row"
              >
                <span className="icon-circle icon-circle--sm icon-circle--plain">
                  <LibraryIcon />
                </span>
                <div className="row__text">
                  <div className="row__title">{subject.name}</div>
                  <div className="row__sub">{lecturesCount(subject.source_count || 0)}</div>
                </div>
                <div className="row__end">
                  <span className="badge badge--warn">على الجهاز</span>
                  <span className="row__chev">
                    <ChevronIcon />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : null}

        <div className="card stack">
          <form className="stack" onSubmit={onCreate} data-testid="local-subject-form">
            <div className="field">
              <label className="label" htmlFor="local-subject-name">
                مادة على الجهاز
              </label>
              <input
                className="input"
                id="local-subject-name"
                name="name"
                placeholder="مثال: فسيولوجي"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="local-subject-scope">
                لو رفعتها للسيرفر تبقى
              </label>
              <select
                className="input"
                id="local-subject-scope"
                value={scope}
                onChange={(event) => setScope(event.target.value)}
              >
                <option value="private">خاصة بيا</option>
                <option value="team">مشتركة مع الفريق</option>
              </select>
            </div>
            <button className="btn btn--primary btn--block" type="submit" disabled={busy === 'create'}>
              <PlusIcon className="icon icon--sm" />
              {busy === 'create' ? 'بتتعمل…' : 'اعمل المادة على الجهاز'}
            </button>
          </form>

          <div className="divider" />

          <div className="stack--row">
            <button
              className="btn btn--secondary"
              type="button"
              onClick={onExport}
              disabled={busy === 'export' || !counts || counts.sources === 0}
              data-testid="local-export"
            >
              {busy === 'export' ? 'بيتصدّر…' : 'صدّر نسخة'}
            </button>
            <label className="btn btn--ghost" htmlFor="local-import">
              {busy === 'import' ? 'بيستورد…' : 'استورد نسخة'}
            </label>
            <input
              id="local-import"
              type="file"
              accept=".zip,application/zip"
              className="visually-hidden"
              onChange={onImport}
              data-testid="local-import"
            />
          </div>
          <p className="small">
            ملف واحد فيه البيانات JSON والـPDF جوّه zip. استيراده على جهاز تاني بيرجّع المكتبة زي ما هي.
          </p>

          {error ? <span className="err" data-testid="local-error">{error}</span> : null}
          {note ? <span className="hint" data-testid="local-note">{note}</span> : null}
        </div>

        {counts && counts.sources ? (
          <p className="caption">
            {pluralizeAr(counts.sources, 'محاضرة واحدة', 'محاضرتين', 'محاضرات')} و{pluralizeAr(counts.pages, 'صفحة واحدة', 'صفحتين', 'صفحات')} على الجهاز. مفيش ولا صف منهم على السيرفر.
          </p>
        ) : null}
      </div>
    </section>
  );
}
