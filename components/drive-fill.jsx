'use client';
// «كمّل الناقص»: بيبعت الفولدر للسيرفر، والسيرفر يعيد الاستخراج ويرجّع
// اللي محتاج مفتاح موديل بدل ما يعدي بصمت.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { countPhrase } from '../lib/count';

export function DriveFill({ folderId, gaps }) {
  const router = useRouter();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/drive/fill', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ folderId }),
      });
      setState(await res.json());
      router.refresh();
    } catch {
      setState({ ok: false, error: 'مش قادرين نكمّل دلوقتي.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" data-testid="drive-fill">
      <button type="button" className="btn btn--secondary btn--sm" onClick={run} disabled={busy}>
        {busy ? 'بيكمّل…' : 'كمّل الناقص'}
      </button>
      {state ? (
        <div className="muted" data-testid="drive-fill-result">
          {state.ok ? (
            <>
              {state.reExtracted
                ? `اتصلح استخراج ${countPhrase(state.reExtracted, 'lecture')}`
                : 'مفيش استخراج محتاج تصليح'}
              {state.needsKey ? ` · ${countPhrase(state.needsKey, 'lecture')} محتاجة مفتاح موديل` : ''}
            </>
          ) : (
            state.error || 'مكمّلناش'
          )}
        </div>
      ) : null}
    </div>
  );
}
