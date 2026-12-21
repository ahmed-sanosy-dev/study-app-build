'use client';

import { useEffect } from 'react';

// بيسجّل الـservice worker اللي بيخلي التطبيق يفتح من غير نت.
// على HTTPS بس (أو localhost للتطوير) — غير كده المتصفح بيرفض التسجيل أصلًا.
export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const secure =
      location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!secure) return;

    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // لو التسجيل فشل التطبيق بيكمل عادي، بس من غير فتح من غير نت
    });
  }, []);

  return null;
}
