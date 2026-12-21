'use client';

import { useEffect, useRef, useState } from 'react';

// فورم السؤال: بياخد المفتاح من المتصفح (لو المستخدم حافظه من الإعدادات)
// وبيحطه في الحقول المخفية قبل الإرسال، فالسيرفر بيستخدمه للطلب ده بس.
export default function ChatAskForm({ action, sourceId, subjectId, disabled }) {
  const formRef = useRef(null);
  const keyRef = useRef(null);
  const providerRef = useRef(null);
  const [hasKey, setHasKey] = useState(false);

  const sync = () => {
    try {
      const k = localStorage.getItem('model_key') || '';
      const p = localStorage.getItem('model_provider') || 'gemini';
      if (keyRef.current) keyRef.current.value = k;
      if (providerRef.current) providerRef.current.value = p;
      setHasKey(Boolean(k));
    } catch {
      setHasKey(false);
    }
  };

  useEffect(() => {
    sync();
  }, []);

  return (
    <form action={action} className="stack mt-3" ref={formRef} onSubmit={sync}>
      <input type="hidden" name="source_id" value={sourceId || ''} />
      <input type="hidden" name="subject_id" value={subjectId || ''} />
      <input type="hidden" name="model_key" defaultValue="" ref={keyRef} />
      <input type="hidden" name="model_provider" defaultValue="gemini" ref={providerRef} />
      <label className="field">
        <span className="field__label">سؤالك</span>
        <input className="input" name="question" type="text" required disabled={disabled} />
      </label>
      {hasKey ? null : (
        <div className="small">
          مفيش مفتاح محفوظ على الجهاز ده. ضيفه من <a className="accent-text" href="/settings">الإعدادات</a> الأول.
        </div>
      )}
      <button className="btn btn--primary btn--block" type="submit" disabled={disabled}>
        ابعت
      </button>
    </form>
  );
}
