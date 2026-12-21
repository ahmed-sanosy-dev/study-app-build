'use client';
// كارت مراجعة واحد في المرة: الصفحة والسبب، وزرارين بس — «عرفت» أو «لسه».
import { useState } from 'react';
import Link from 'next/link';
import { countPhrase } from '../lib/count';
import { useRouter } from 'next/navigation';

export function ReviewPanel({ items }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState([]);
  const item = items[index];

  async function answer(known) {
    if (busy || !item) return;
    setBusy(true);
    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: item.id, known }),
      });
      const json = await res.json();
      setAnswers((a) => [...a, { known, nextInDays: json && json.nextInDays !== undefined ? json.nextInDays : null }]);
    } finally {
      setBusy(false);
      setIndex((i) => i + 1);
    }
  }

  if (!item) {
    const known = answers.filter((a) => a.known);
    const missed = answers.filter((a) => !a.known);
    const knownDays = known.map((a) => a.nextInDays).filter((d) => typeof d === 'number' && d > 0);
    const soonest = knownDays.length ? Math.min(...knownDays) : null;
    return (
      <section className="card" data-testid="review-done">
        <div className="empty">
          <div className="empty__title">خلصت مراجعة النهاردة</div>
          {known.length ? (
            <div className="empty__line">
              {countPhrase(known.length, 'point')}
              {soonest ? ` هترجع بعد ${countPhrase(soonest, 'day')}` : ' اتحسبت عرفت'}.
            </div>
          ) : null}
          {missed.length ? (
            <div className="empty__line">{countPhrase(missed.length, 'point')} هترجع بعد 4 ساعات.</div>
          ) : null}
          <Link className="btn btn--secondary btn--sm" href="/">
            رجوع
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="card" data-testid="review-card">
      <div className="caption">
        {index + 1} من {items.length}
      </div>
      <div className="card__title">
        <bdi>{item.source_title}</bdi>
      </div>
      <div className="muted">صفحة {item.page_number}</div>
      {item.page_text ? (
        <div className="muted" style={{ marginBlock: 'var(--s-3)' }}>
          {String(item.page_text).slice(0, 220)}…
        </div>
      ) : null}
      <div className="row row--flat">
        <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={() => answer(true)}>
          عرفت
        </button>
        <button type="button" className="btn btn--secondary btn--sm" disabled={busy} onClick={() => answer(false)}>
          لسه
        </button>
      </div>
    </section>
  );
}
