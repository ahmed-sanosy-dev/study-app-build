'use client';
// «صدّر كـ Google Doc»: بينشئ المستند في درايف وبيعرض اسمه أو سبب الفشل.
import { useState } from 'react';

export function DriveExport({ sourceId }) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/drive/export', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sourceId }),
      });
      setState(await res.json());
    } catch {
      setState({ ok: false, error: 'التصدير وقف. جرّب تاني.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" data-testid="drive-export">
      <button type="button" className="btn btn--secondary btn--sm" onClick={run} disabled={busy}>
        {busy ? 'بيصدّر…' : 'صدّر كـ Google Doc'}
      </button>
      {state ? (
        <div className="muted" data-testid="drive-export-result">
          {state.ok ? `اتعمل المستند: ${state.name}` : state.error || 'التصدير مش ناجح'}
        </div>
      ) : null}
    </div>
  );
}
