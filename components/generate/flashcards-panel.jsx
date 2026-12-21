'use client';

// جلسة الفلاش كاردز: وش → اقلب → عرفت/لسه → الكارت اللي بعده.
// الجلسة شغالة على الكروت المخزنة من غير مفتاح؛ المفتاح محتاجينه للتوليد بس.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

// مفتاح المستخدم محفوظ على جهازه (نفس اللي بيتحفظ من الإعدادات) وبيتبعت في هيدر
// الطلب للنداء ده بس — مش في الـbody ولا في الـquery، عشان مايتسجلش في أي لوج.
function localKey() {
  try {
    const key = (localStorage.getItem('model_key') || '').trim();
    // قسم «ولّد» بيطلب التوليد من هنا.
  useEffect(() => {
    const handler = (event) => {
      if (event?.detail === 'flashcards') generate();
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

export function FlashcardsPanel({ sourceId, initialCards = [], hasKey = false }) {
  const [cards, setCards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState([]);
  const [again, setAgain] = useState([]);
  const [busy, setBusy] = useState(false);
  // مفتاح الجهاز بيعتبر مفتاح: الزرار بيتفتح بيه حتى لو السيرفر مالوش env.
  const [deviceKey, setDeviceKey] = useState(false);
  // من غير مفتاح ومن غير كروت: الحالة الابتدائية هي رسالة الإعدادات نفسها.
  const [error, setError] = useState(hasKey ? '' : 'no-key');

  const total = cards.length;
  const current = cards[index];
  const finished = total > 0 && index >= total;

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
      const res = await fetch('/api/flashcards', {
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
      setCards(data.cards || []);
      setIndex(0);
      setFlipped(false);
      setKnown([]);
      setAgain([]);
    } catch {
      setError('failed');
    } finally {
      setBusy(false);
    }
  }, [sourceId]);

  const next = useCallback(
    (knew) => {
      if (!current) return;
      if (knew) setKnown((list) => [...list, current.id]);
      else setAgain((list) => [...list, current.id]);
      setFlipped(false);
      setIndex((i) => i + 1);
    },
    [current],
  );

  const restart = useCallback(() => {
    setIndex(0);
    setFlipped(false);
    setKnown([]);
    setAgain([]);
  }, []);

  const counter = useMemo(() => {
    if (!total) return '';
    const shown = Math.min(index + 1, total);
    return `${shown} من ${total}`;
  }, [index, total]);

  // قسم «ولّد» بيطلب التوليد من هنا.
  useEffect(() => {
    const handler = (event) => {
      if (event?.detail === 'flashcards') generate();
    };
    window.addEventListener('study:generate', handler);
    return () => window.removeEventListener('study:generate', handler);
  }, [generate]);

  if (!total) {
    return (
      <section className="card stack">
        <div className="card__head">
          <h2>فلاش كاردز</h2>
        </div>
        <p className="small">
          {error === 'no-key'
            ? 'عايز تولّد كروت مراجعة؟ ضيف مفتاحك من الإعدادات، وبعدها ارجع هنا.'
            : error === 'no-text'
              ? 'المحاضرة مفيهاش نص كفاية لتوليد كروت.'
              : error
                ? 'التوليد ماحصلش. المفتاح ممكن يكون غلط، أو الموديل مش متاح دلوقتي.'
                : 'لسه مفيش كروت للمحاضرة دي.'}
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
            {busy ? 'بيولّد…' : error ? 'جرّب تاني' : 'ولّد كروت مراجعة'}
          </button>
        )}
        {!(hasKey || deviceKey) && error !== 'no-key' ? <p className="caption">التوليد محتاج مفتاح من الإعدادات.</p> : null}
      </section>
    );
  }

  if (finished) {
    return (
      <section className="card stack">
        <div className="card__head">
          <h2>خلصت الجلسة</h2>
          <span className="caption">{counter}</span>
        </div>
        <div className="row row--flat">
          <div className="row__text">
            <div className="row__title">عرفت {known.length}</div>
            <div className="row__sub">لسه محتاج مراجعة: {again.length}</div>
          </div>
        </div>
        <button className="btn btn--secondary btn--block" type="button" onClick={restart}>
          ابدأ الجلسة تاني
        </button>
      </section>
    );
  }

  return (
    <section className="card stack">
      <div className="card__head">
        <h2>فلاش كاردز</h2>
        <span className="caption">{counter}</span>
      </div>

      <div className="flashcard" onClick={() => setFlipped((v) => !v)} role="button" tabIndex={0}
           onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFlipped((v) => !v); } }}>
        <div className="flashcard__label">{flipped ? 'الضهر' : 'الوش'}</div>
        <div className="flashcard__text">{flipped ? current.back : current.front}</div>
        <div className="flashcard__foot">
          <span className="caption">{current.concept} · صفحة {current.pageNumber}</span>
          <span className="caption">{flipped ? 'دوس ترجع للوش' : 'دوس تقلب'}</span>
        </div>
      </div>

      <div className="stack--row">
        <button className="btn btn--secondary grow" type="button" onClick={() => next(false)}>
          لسه
        </button>
        <button className="btn btn--primary grow" type="button" onClick={() => next(true)}>
          عرفت
        </button>
      </div>
      <p className="caption">عرفت {known.length} · لسه {again.length}</p>
    </section>
  );
}
