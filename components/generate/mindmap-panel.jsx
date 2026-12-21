'use client';

// الخريطة الذهنية: جذر، وتحته فروع، وتحت كل فرع نقطه. القراءة بلا مفتاح،
// والمفتاح بيتطلب في التوليد بس (زي الكروت والمقالي).
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

function localKey() {
  try {
    const key = (localStorage.getItem('model_key') || '').trim();
    // قسم «ولّد» بيطلب التوليد من هنا.
  useEffect(() => {
    const handler = (event) => {
      if (event?.detail === 'mindmap') generate();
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

export function MindmapPanel({ sourceId, initialMap = { root: '', branches: [] }, hasKey = false }) {
  const [map, setMap] = useState(initialMap);
  const [busy, setBusy] = useState(false);
  const [deviceKey, setDeviceKey] = useState(false);
  const [error, setError] = useState(hasKey ? '' : 'no-key');

  useEffect(() => {
    if (!localKey()) return;
    setDeviceKey(true);
    setError((current) => (current === 'no-key' ? '' : current));
  }, []);
  const generate = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const key = localKey();
      const res = await fetch('/api/mindmap', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(key ? { 'x-model-key': key.key, 'x-model-provider': key.provider } : {}),
        },
        body: JSON.stringify({ sourceId }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.code === 'no-key' ? 'no-key' : data.code === 'no-text' ? 'no-text' : 'failed');
        return;
      }
      setMap({ root: data.root, branches: data.branches || [] });
    } catch {
      setError('failed');
    } finally {
      setBusy(false);
    }
  }, [sourceId]);

  // قسم «ولّد» بيطلب التوليد من هنا.
  useEffect(() => {
    const handler = (event) => {
      if (event?.detail === 'mindmap') generate();
    };
    window.addEventListener('study:generate', handler);
    return () => window.removeEventListener('study:generate', handler);
  }, [generate]);

  if (!map.branches.length) {
    return (
      <section className="card stack" data-testid="mindmap-panel">
        <div className="card__head">
          <h2>خريطة ذهنية</h2>
        </div>
        <p className="small">
          {error === 'no-key'
            ? 'عايز خريطة للمحاضرة؟ ضيف مفتاحك من الإعدادات، وبعدها ارجع هنا.'
            : error === 'no-text'
              ? 'المحاضرة مفيهاش نص كفاية لخريطة.'
              : error
                ? 'التوليد ماحصلش. المفتاح ممكن يكون غلط، أو الموديل مش متاح دلوقتي.'
                : 'لسه مفيش خريطة للمحاضرة دي.'}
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
            data-testid="mindmap-generate"
          >
            {busy ? 'بيرسم…' : error ? 'جرّب تاني' : 'ارسم الخريطة'}
          </button>
        )}
        {!(hasKey || deviceKey) && error !== 'no-key' ? (
          <p className="caption">التوليد محتاج مفتاح من الإعدادات.</p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="card stack" data-testid="mindmap-panel">
      <div className="card__head">
        <h2>خريطة ذهنية</h2>
        <span className="mindmap__count">{map.branches.length} فروع</span>
      </div>
      <div className="mindmap">
        <div className="mindmap__root" data-testid="mindmap-root">
          {map.root}
        </div>
        <ul className="mindmap__tree">
          {map.branches.map((branch) => (
            <li className="mindmap__branch" key={branch.id}>
              <div className="mindmap__label">
                {branch.label}
                <span className="caption"> · صفحة {branch.pageNumber}</span>
              </div>
              {branch.children.length ? (
                <ul className="mindmap__leaves">
                  {branch.children.map((child) => (
                    <li key={child.id}>
                      {child.label}
                      <span className="caption"> · صفحة {child.pageNumber}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
