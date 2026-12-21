'use client';

// شاشة التصدير والاستيراد: ملف واحد، ونتيجة واضحة بعد كل عملية.
import { useCallback, useEffect, useState } from 'react';
import { pluralizeAr } from '../../lib/ar.mjs';
import { localCounts } from '../../lib/local/db.mjs';
import { buildBackup, restoreBackup } from '../../lib/local/backup.mjs';
import { persistStorage } from '../../lib/local/opfs.mjs';
import { StorageWarning } from './storage-warning';

export default function LocalBackupPanel() {
  const [counts, setCounts] = useState(null);
  const [storage, setStorage] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [result, setResult] = useState(null);

  const load = useCallback(async () => {
    setCounts(await localCounts());
    setStorage(await persistStorage());
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  async function onExport() {
    setBusy('export');
    setError('');
    setNote('');
    setResult(null);
    try {
      const { bytes, filename, manifest, missing } = await buildBackup();
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 8000);
      setResult({ kind: 'export', filename, ...manifest.counts, missing: missing.length });
      setNote('الملف نزل على جهازك: ' + filename);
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
    setResult(null);
    try {
      const out = await restoreBackup(await file.arrayBuffer());
      await load();
      setResult({ kind: 'import', ...out });
      setNote('الاستيراد خلص: ' + out.sources + ' محاضرة و' + out.files + ' ملف PDF.');
    } catch (err) {
      setError('الاستيراد فشل: ' + (err?.message || String(err)));
    } finally {
      event.target.value = '';
      setBusy('');
    }
  }

  return (
    <div className="stack">
      <StorageWarning />

      <section className="section section--flush">
        <div className="section__head">
          <h2>تصدير</h2>
          <span className="caption">
            {counts ? counts.subjects + ' مادة · ' + counts.sources + ' محاضرة · ' + counts.pages + ' صفحة' : 'بيتحمّل'}
          </span>
        </div>
        <div className="card stack">
          <p className="small">ملف واحد: البيانات JSON والـPDF جوّه zip. خليه في مكان آمن (درايف أو فلاشة).</p>
          <button
            className="btn btn--primary"
            type="button"
            onClick={onExport}
            disabled={busy === 'export' || !counts || counts.sources === 0}
            data-testid="backup-export"
          >
            {busy === 'export' ? 'بيتصدّر…' : 'صدّر نسخة دلوقتي'}
          </button>
        </div>
      </section>

      <section className="section section--flush">
        <div className="section__head">
          <h2>استيراد</h2>
        </div>
        <div className="card stack">
          <p className="small">الاستيراد بيستبدل المكتبة اللي على الجهاز باللي في الملف.</p>
          <label className="btn btn--secondary" htmlFor="backup-import">
            {busy === 'import' ? 'بيستورد…' : 'اختار ملف النسخة'}
          </label>
          <input
            id="backup-import"
            type="file"
            accept=".zip,application/zip"
            className="visually-hidden"
            onChange={onImport}
            data-testid="backup-import"
          />
        </div>
      </section>

      {result ? (
        <div className="card" data-testid="backup-result">
          <div className="row__title">{result.kind === 'export' ? 'النسخة اتصدرت' : 'النسخة اتسترجعت'}</div>
          <p className="small mt-2">
            {pluralizeAr(result.subjects, 'مادة واحدة', 'مادتين', 'مواد')} · {pluralizeAr(result.sources, 'محاضرة واحدة', 'محاضرتين', 'محاضرات')} · {pluralizeAr(result.pages, 'صفحة واحدة', 'صفحتين', 'صفحات')}
            {result.files ? ' · ' + result.files + ' ملف PDF' : ''}
            {result.missing ? ' · ' + result.missing + ' ملف ناقص' : ''}
          </p>
        </div>
      ) : null}

      {storage ? (
        <p className="small">
          {storage.persisted ? 'التخزين مستقر.' : 'التخزين مش مستقر.'}
          {storage.quota
            ? ' مستخدم ' + Math.round((storage.usage || 0) / (1024 * 1024)) + ' ميجا من ' + Math.round(storage.quota / (1024 * 1024)) + ' ميجا.'
            : ''}
        </p>
      ) : null}

      {error ? <span className="err" data-testid="backup-error">{error}</span> : null}
      {note ? <span className="hint" data-testid="backup-note">{note}</span> : null}
    </div>
  );
}
