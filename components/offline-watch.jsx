'use client';

import { useEffect, useState } from 'react';
import { OfflineStrip } from './states';

// شريط بيبان لما النت يقطع والتطبيق مفتوح، وبيمنع الروابط إنها تحاول تتنقل
// بالراوتر (اللي محتاج نت) — بيخلي المتصفح يطلب الصفحة كاملة، والـservice worker
// بيرد من الكاش أو بقشرة «مفيش نت».
export default function OfflineWatch() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    if (!offline) return undefined;
    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin) return;
      event.preventDefault();
      location.assign(url.href);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [offline]);

  if (!offline) return null;

  return (
    <div className="offline-slot">
      <OfflineStrip>مفيش نت دلوقتي. الصفحات اللي زرتها قبل كده بس اللي هتفتح.</OfflineStrip>
    </div>
  );
}
