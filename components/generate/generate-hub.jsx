'use client';

// قسم «ولّد»: مكان واحد لأربع مولدات. الأزرار بتبعت حدث للمكوّن المسؤول
// وبعدها بتنزّل الشاشة على نتيجته — والجلسات نفسها بتفضل ظاهرة تحت على طول.
import { useCallback, useEffect } from 'react';
import { CheckIcon } from '../icons';

const ITEMS = [
  { key: 'quiz', label: 'كويز وملخص', anchor: 'panel-quiz' },
  { key: 'flashcards', label: 'فلاش كاردز', anchor: 'panel-flashcards' },
  { key: 'essay', label: 'أسئلة مقالية', anchor: 'panel-essay' },
  { key: 'mindmap', label: 'خريطة ذهنية', anchor: 'panel-mindmap' },
];

export function GenerateHub({ status = {}, auto = null }) {
  const go = useCallback((item) => {
    try {
      window.dispatchEvent(new CustomEvent('study:generate', { detail: item.key }));
    } catch {
      /* ignore */
    }
    const node = document.getElementById(item.anchor);
    if (node) node.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);

  // أمر «كويز <المحاضرة>» بيفتح الصفحة دي ومعاه auto، فبيبدأ التوليد على طول
  // من غير ما حد يدوس تاني — «تنفيذ بلا سؤال».
  useEffect(() => {
    if (!auto) return;
    const item = ITEMS.find((i) => i.key === auto);
    if (!item) return;
    const t = setTimeout(() => go(item), 300);
    return () => clearTimeout(t);
  }, [auto, go]);

  return (
    <section className="card stack" data-testid="generate-hub">
      <div className="card__head">
        <h2>ولّد</h2>
        <span className="caption">كل المولدات من هنا</span>
      </div>
      <div className="stack--row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className="btn btn--secondary btn--sm grow"
            data-testid={'hub-' + item.key}
            onClick={() => go(item)}
          >
            {item.label}
            {status[item.key] ? <CheckIcon width={14} height={14} /> : null}
          </button>
        ))}
      </div>
      <p className="caption">
        اللي متولد بيظهر تحت في كارت لوحده، والجلسة بتشتغل من غير مفتاح. التوليد الجديد محتاج مفتاح من الإعدادات.
      </p>
    </section>
  );
}
