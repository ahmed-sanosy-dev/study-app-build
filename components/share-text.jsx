'use client';

// نسخ ومشاركة نص المحاضرة: زرارين بس، وحالة واضحة بعد كل ضغطة.
// لو المتصفح مش بيدعم المشاركة، بننسخ بدالها ونقول للمستخدم.
import { useCallback, useState } from 'react';

export function ShareText({ title = '', text = '', extra = null }) {
  const [note, setNote] = useState('');

  const copy = useCallback(async () => {
    const body = text || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(body);
        setNote('اتنسخ');
        return true;
      }
    } catch {
      /* بنكمل على الطريقة القديمة */
    }
    try {
      const area = document.createElement('textarea');
      area.value = body;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const done = document.execCommand('copy');
      document.body.removeChild(area);
      setNote(done ? 'اتنسخ' : 'النسخ مش مسموح في المتصفح ده');
      return done;
    } catch {
      setNote('النسخ مش مسموح في المتصفح ده');
      return false;
    }
  }, [text]);

  const share = useCallback(async () => {
    if (!text) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: title || 'محاضرة', text });
        setNote('اتشارك');
        return;
      } catch (err) {
        if (String(err && err.name) === 'AbortError') {
          setNote('');
          return;
        }
      }
    }
    const ok = await copy();
    if (ok) setNote('المشاركة مش مدعومة هنا، فانسخنا النص');
  }, [copy, text, title]);

  return (
    <section className="card stack">
      <div className="card__head">
        <h2>نص المحاضرة</h2>
        {note ? <span className="caption" data-testid="share-note">{note}</span> : null}
      </div>
      <p className="caption">تنسخه تحطه في واتساب أو تلخّصه، أو تشاركه على طول.</p>
      <div className="stack--row">
        <button className="btn btn--secondary grow" type="button" onClick={copy} data-testid="copy-text">
          انسخ النص
        </button>
        <button className="btn btn--secondary grow" type="button" onClick={share} data-testid="share-text">
          شارك
        </button>
        {extra}
      </div>
    </section>
  );
}
