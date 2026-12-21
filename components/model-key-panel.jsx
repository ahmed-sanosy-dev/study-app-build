'use client';

import { useEffect, useRef, useState } from 'react';

const PROVIDERS = [
  { value: 'gemini', label: 'Gemini' },
  { value: 'groq', label: 'Groq' },
];

export default function ModelKeyPanel() {
  const [provider, setProvider] = useState('gemini');
  const [key, setKey] = useState('');
  const [saved, setSaved] = useState(null);
  const [note, setNote] = useState(null);
  const keyRef = useRef(null);

  useEffect(() => {
    try {
      const p = localStorage.getItem('model_provider');
      const k = localStorage.getItem('model_key');
      if (p) setProvider(p);
      if (k) setSaved({ provider: p || 'gemini', length: k.length });
    } catch {
      setNote('المتصفح مش سامح لنا نستخدم التخزين المحلي، فالمفتاح مش هيتحفظ.');
    }
  }, []);

  // الوصول من زرار «افتح الإعدادات وحط المفتاح»: الشاشة تروح للخانة والمؤشر يبقى جواها.
  useEffect(() => {
    let wanted = false;
    try {
      wanted = new URLSearchParams(window.location.search).get('focus') === 'key';
    } catch {
      wanted = false;
    }
    if (!wanted) return;
    const node = keyRef.current;
    if (!node) return;
    node.scrollIntoView({ block: 'center' });
    node.focus({ preventScroll: true });
  }, []);

  function save() {
    const clean = key.trim();
    if (!clean) {
      setNote('لصق المفتاح الأول.');
      return;
    }
    try {
      localStorage.setItem('model_provider', provider);
      localStorage.setItem('model_key', clean);
      setSaved({ provider, length: clean.length });
      setKey('');
      setNote('اتحفظ على الجهاز ده.');
    } catch {
      setNote('مش قادرين نحفظ في المتصفح.');
    }
  }

  function clear() {
    try {
      localStorage.removeItem('model_key');
      localStorage.removeItem('model_provider');
    } catch {
      /* ignore */
    }
    setSaved(null);
    setNote('اتمسح من الجهاز.');
  }

  return (
    <div className="stack">
      <p className="small">
        الشات والكويزات محتاجة مفتاح موديل. المفتاح بيتحفظ في المتصفح على جهازك بس، ومابيتخزنش على
        السيرفر، وبيتبعت مع طلبك انت بس.
      </p>

      {saved ? (
        <div className="row__sub">
          مفتاح محفوظ: {saved.provider === 'groq' ? 'Groq' : 'Gemini'} · {saved.length} حرف
        </div>
      ) : (
        <div className="row__sub">مفيش مفتاح محفوظ على الجهاز ده</div>
      )}

      <label className="field">
        <span className="field__label">المزوّد</span>
        <select className="input" value={provider} onChange={(e) => setProvider(e.target.value)}>
          {PROVIDERS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field__label">المفتاح</span>
        <input
          ref={keyRef}
          id="model-key"
          className="input"
          type="password"
          dir="ltr"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="AIza… أو gsk_…"
        />
      </label>

      {note ? <div className="small">{note}</div> : null}

      <div className="row">
        <button className="btn btn--secondary btn--sm" type="button" onClick={save}>
          احفظ على الجهاز
        </button>
        <button className="btn btn--ghost btn--sm" type="button" onClick={clear}>
          امسح المفتاح
        </button>
      </div>
    </div>
  );
}
