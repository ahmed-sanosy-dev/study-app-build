'use client';

import { useRef, useState } from 'react';

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' بايت';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' كيلو';
  return (bytes / (1024 * 1024)).toFixed(1) + ' ميجا';
}

export default function FilePicker({ id = 'file', name = 'file', label = 'ملف المحاضرة', accept = 'application/pdf', maxMb = 50, onPick = null }) {
  const inputRef = useRef(null);
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState('');

  function handleChange(event) {
    const next = event.target.files && event.target.files[0];
    if (!next) {
      setPicked(null);
      setError('');
      if (onPick) onPick(null);
      return;
    }
    const isPdf = next.type === 'application/pdf' || /\.pdf$/i.test(next.name);
    if (!isPdf) {
      setPicked(null);
      setError('الملف لازم يكون PDF.');
      event.target.value = '';
      if (onPick) onPick(null);
      return;
    }
    if (next.size > maxMb * 1024 * 1024) {
      setPicked(null);
      setError('الملف أكبر من ' + maxMb + ' ميجا.');
      event.target.value = '';
      if (onPick) onPick(null);
      return;
    }
    setError('');
    setPicked({ name: next.name, size: next.size });
    if (onPick) onPick(next);
  }

  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input ref={inputRef} className="visually-hidden" id={id} name={name} type="file" accept={accept} tabIndex={-1} onChange={handleChange} />
      <div className="stack--row" style={{ gap: 12 }}>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => inputRef.current && inputRef.current.click()}>
          اختر ملف PDF
        </button>
        <span className={'file-meta' + (picked ? '' : ' file-meta--empty')}>
          {picked ? picked.name + ' · ' + formatSize(picked.size) : 'مفيش ملف مختار'}
        </span>
      </div>
      {error ? <span className="err">{error}</span> : <span className="hint">PDF بس، حد أقصى {maxMb} ميجا للملف.</span>}
    </div>
  );
}
