'use client';

import { useState } from 'react';
import { pluralizeAr } from '../lib/ar.mjs';
import { useRouter } from 'next/navigation';
import { startRegistration } from '@simplewebauthn/browser';

export default function PasskeyPanel({ count = 0 }) {
  const [state, setState] = useState({ busy: false, ok: null, error: null });
  const router = useRouter();

  async function add() {
    setState({ busy: true, ok: null, error: null });
    try {
      const options = await fetch('/api/passkeys/register/options', { method: 'POST' }).then((r) => r.json());
      if (options.error) throw new Error(options.error);
      const response = await startRegistration({ optionsJSON: options });
      const res = await fetch('/api/passkeys/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ response, label: (navigator.userAgentData?.platform || 'جهاز').slice(0, 40) }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'المفتاح ماتسجلش');
      setState({ busy: false, ok: 'المفتاح اتسجل على الجهاز ده. تقدر تدخل بيه من صفحة الدخول.', error: null });
      router.refresh();
    } catch (err) {
      setState({ busy: false, ok: null, error: String(err.message || err) });
    }
  }

  return (
    <div className="stack">
      <p className="small">
        مفتاح الدخول بيخليك تدخل ببصمة أو وش الجهاز من غير كلمة سر. المفتاح نفسه بيفضل على جهازك،
        والسيرفر بيحفظ المفتاح العام بس.
      </p>
      <div className="row__sub">{count ? `${pluralizeAr(count, 'مفتاح واحد', 'مفتاحين', 'مفاتيح')} مسجل` : 'مفيش مفاتيح مسجلة لسه'}</div>
      {state.error ? <div className="err">{state.error}</div> : null}
      {state.ok ? <div className="small">{state.ok}</div> : null}
      <button className="btn btn--secondary btn--block" type="button" onClick={add} disabled={state.busy}>
        {state.busy ? 'بيتسجل…' : 'ضيف مفتاح على الجهاز ده'}
      </button>
    </div>
  );
}
