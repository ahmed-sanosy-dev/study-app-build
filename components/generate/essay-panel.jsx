'use client';

// الأسئلة المقالية: سؤال مفتوح لكل مفهوم، وكل سؤال ليه «اعرض الإجابة النموذجية».
// القراءة من المخزن شغالة من غير مفتاح؛ المفتاح للتوليد بس.
import { useCallback, useState } from 'react';
import Link from 'next/link';

export function EssayPanel({ sourceId, initialQuestions = [], hasKey = false }) {
  const [questions, setQuestions] = useState(initialQuestions);
  const [open, setOpen] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(hasKey ? '' : 'no-key');

  const generate = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/essay', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sourceId }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.code === 'no-key' ? 'no-key' : data.code === 'no-text' ? 'no-text' : 'failed');
        return;
      }
      setQuestions(data.questions || []);
      setOpen({});
    } catch {
      setError('failed');
    } finally {
      setBusy(false);
    }
  }, [sourceId]);

  const toggle = useCallback((id) => {
    setOpen((map) => ({ ...map, [id]: !map[id] }));
  }, []);

  if (!questions.length) {
    return (
      <section className="card stack">
        <div className="card__head">
          <h2>أسئلة مقالية</h2>
        </div>
        <p className="small">
          {error === 'no-key'
            ? 'عايز أسئلة مقالية؟ ضيف مفتاحك من الإعدادات، وبعدها ارجع هنا.'
            : error === 'no-text'
              ? 'المحاضرة مفيهاش نص كفاية لتوليد أسئلة.'
              : error
                ? 'التوليد ماحصلش. المفتاح ممكن يكون غلط، أو الموديل مش متاح دلوقتي.'
                : 'لسه مفيش أسئلة للمحاضرة دي.'}
        </p>
        {error === 'no-key' ? (
          <Link className="btn btn--secondary btn--block" href="/settings?focus=key">
            افتح الإعدادات وحط المفتاح
          </Link>
        ) : (
          <button className="btn btn--primary btn--block" type="button" onClick={generate} disabled={busy || !hasKey}>
            {busy ? 'بيولّد…' : error ? 'جرّب تاني' : 'ولّد أسئلة مقالية'}
          </button>
        )}
        {!hasKey && error !== 'no-key' ? <p className="caption">التوليد محتاج مفتاح من الإعدادات.</p> : null}
      </section>
    );
  }

  return (
    <section className="card stack">
      <div className="card__head">
        <h2>أسئلة مقالية</h2>
        <span className="caption">{questions.length} سؤال</span>
      </div>
      {questions.map((item, index) => (
        <div className="stack" key={item.id} data-testid={'essay-' + index}>
          <div className="row row--flat">
            <div className="row__text">
              <div className="row__title">
                {index + 1}. {item.question}
              </div>
              <div className="row__sub">
                {item.concept} · صفحة {item.pageNumber}
              </div>
            </div>
          </div>
          {open[item.id] ? (
            <p className="small" data-testid={'essay-answer-' + index}>
              {item.answer}
            </p>
          ) : (
            <button className="btn btn--secondary btn--sm" type="button" onClick={() => toggle(item.id)}>
              اعرض الإجابة النموذجية
            </button>
          )}
          {open[item.id] ? (
            <button className="btn btn--ghost btn--sm" type="button" onClick={() => toggle(item.id)}>
              اخفِ الإجابة
            </button>
          ) : null}
        </div>
      ))}
    </section>
  );
}
