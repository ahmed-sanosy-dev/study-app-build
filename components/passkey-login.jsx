'use client';

import { useState } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';

export default function PasskeyLogin() {
  const [state, setState] = useState({ busy: false, error: null });

  async function signIn() {
    setState({ busy: true, error: null });
    try {
      const options = await fetch('/api/passkeys/login/options', { method: 'POST' }).then((r) => r.json());
      if (options.error) throw new Error(options.error);
      const response = await startAuthentication({ optionsJSON: options });
      const res = await fetch('/api/passkeys/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ response }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'الدخول ماحصلش');
      window.location.assign('/');
    } catch (err) {
      setState({ busy: false, error: String(err.message || err) });
    }
  }

  return (
    <div className="stack">
      {state.error ? <div className="err">{state.error}</div> : null}
      <button className="btn btn--secondary btn--block" type="button" onClick={signIn} disabled={state.busy}>
        {state.busy ? 'بيتحقق…' : 'دخول بمفتاح الجهاز'}
      </button>
    </div>
  );
}
