'use client';
// استيراد فولدر كامل بضغطة: بنبعت الفولدر للسيرفر وبنعرض النتيجة بنفس الشاشة.
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function DriveImport({ folderId, count, remaining = null }) {
  const router = useRouter();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/drive/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ folderId }),
      });
      const json = await res.json();
      setState(json);
      router.refresh();
    } catch {
      setState({ ok: false, error: 'الاستيراد وقف. جرّب تاني.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" data-testid="drive-import">
      {remaining === 0 ? (
        <div className="muted">اتستورد الفولدر — كل ملفاته بقت في المكتبة.</div>
      ) : state?.ok && state.imported > 0 ? (
        <div className="muted">اتستورد الفولدر.</div>
      ) : (
        <button type="button" className="btn btn--primary btn--sm" onClick={run} disabled={busy}>
          {busy ? 'بيستورد…' : `استورد ${count}`}
        </button>
      )}
      {state ? (
        <div className="muted" data-testid="drive-import-result">
          {state.ok
            ? `اتستورد ${state.imported} · اتخطى ${state.skipped} · فشل ${state.failed}`
            : state.error || 'الاستيراد مش ناجح'}
        </div>
      ) : null}
    </div>
  );
}
