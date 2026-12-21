'use client';

// الأسئلة المقالية: سؤال مفتوح لكل مفهوم، وكل سؤال ليه «اعرض الإجابة النموذجية».
// القراءة من المخزن شغالة من غير مفتاح؛ المفتاح للتوليد بس.
import { useCallback, useEffect, useState } from 'react';
import { pluralizeAr } from '../../lib/ar.mjs';
import Link from 'next/link';

// مفتاح المستخدم محفوظ على جهازه (نفس اللي بيتحفظ من الإعدادات) وبيتبعت في هيدر
// الطلب للنداء ده بس — مش في الـbody ولا في الـquery، عشان مايتسجلش في أي لوج.
function localKey() {
  try {
    const key = (localStorage.getItem('model_key') || '').trim();
    // قسم «ولّد» بيطلب التوليد من هنا.
  useEffect(() => {
    const handler = (event) => {
      if (event?.detail === 'essay') generate();
    };
    window.addEventListener('study:generate', handler);
    return () => window.removeEventListener('study:generate', handler);
  }, [generate]);

  if (!key) return null;
    const provider = (localStorage.getItem('model_provider') || 'gemini').trim() || 'gemini';
    return { key, provider };
  } catch {
    return null;
  }
}

export function EssayPanel({ sourceId, initialQuestions = [], hasKey = false }) {
  const [questions, setQuestions] = useState(initialQuestions);
  const [open, setOpen] = useState({});
  const [busy, setBusy] = useState(false);
  // مفتاح الجهاز بيعتبر مفتاح: الزرار بيتفتح بيه حتى لو السيرفر مالوش env.
  const [deviceKey, setDeviceKey] = useState(false);
  const [error, setError] = useState(hasKey ? '' : 'no-key');

  // لو المستخدم حاطط مفتاحه على الجهاز، الحالة الابتدائية مش «مفيش مفتاح».
  useEffect(() => {
    if (!localKey()) return;
    setDeviceKey(true);
    setError((current) => (current === 'no-key' ? '' : current));
  }, []);
  const generate = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/essay', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(localKey() ? { 'x-model-key': localKey().key, 'x-model-provider': localKey().provider } : {}),
        },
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

  // قسم «ولّد» بيطلب التوليد من هنا.
  useEffect(() => {
    const handler = (event) => {
      if (event?.detail === 'essay') generate();
    };
    window.addEventListener('study:generate', handler);
    return () => window.removeEventListener('study:generate', handler);
  }, [generate]);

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
          <button
            className={'btn btn--block ' + (error ? 'btn--primary btn--sm' : 'btn--secondary')}
            type="button"
            onClick={generate}
            disabled={busy || !(hasKey || deviceKey)}
          >
            {busy ? 'بيولّد…' : error ? 'جرّب تاني' : 'ولّد أسئلة مقالية'}
          </button>
        )}
        {!(hasKey || deviceKey) && error !== 'no-key' ? <p className="caption">التوليد محتاج مفتاح من الإعدادات.</p> : null}
      </section>
    );
  }

  return (
    <section className="card stack">
      <div className="card__head">
        <h2>أسئلة مقالية</h2>
        <span className="caption">{pluralizeAr(questions.length, 'سؤال واحد', 'سؤالان', 'أسئلة')}</span>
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
            <button className="btn btn--secondary btn--sm btn--block" type="button" onClick={() => toggle(item.id)}>
              اعرض الإجابة النموذجية
            </button>
          )}
          {open[item.id] ? (
            <button className="btn btn--secondary btn--sm btn--block" type="button" onClick={() => toggle(item.id)}>
              اخفِ الإجابة
            </button>
          ) : null}
        </div>
      ))}
    </section>
  );
}
