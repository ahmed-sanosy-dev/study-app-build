'use client';
// شريط أمر واحد: تكتب اللي عايزه بالعربي، التطبيق ينفّذ على طول من غير تأكيد.
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function CommandBar() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [line, setLine] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(event) {
    event.preventDefault();
    if (busy) return;
    const value = text.trim();
    if (!value) return;
    setBusy(true);
    try {
      const res = await fetch('/api/commands', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: value }),
      });
      const json = await res.json();
      setLine(json);
      if (json && json.ok && json.href) {
        setText('');
        router.push(json.href);
      }
    } catch {
      setLine({ ok: false, message: 'مش قادرين ننفّذ الأمر دلوقتي.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card stack" data-testid="command-bar">
      <div className="card__head">
        <h2>أمر سريع</h2>
        <span className="caption">اكتب أمرك وينفّذ على طول</span>
      </div>
      <form onSubmit={run} className="row row--flat" style={{ gap: 8 }}>
        <input
          className="input grow"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="مثال: راجع النهاردة · كويز المحاضرة الأولى · امتحني"
          aria-label="أمر"
          data-testid="command-input"
        />
        <button type="submit" className="btn btn--secondary btn--sm" disabled={busy} data-testid="command-run">
          نفّذ
        </button>
      </form>
      {line ? (
        <div className="muted" data-testid="command-result">
          {line.ok ? '✓ ' : ''}
          {line.message || line.error}
        </div>
      ) : null}
    </section>
  );
}
