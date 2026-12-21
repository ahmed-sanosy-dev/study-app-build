'use client';

// كارت الإعدادات: حالة التخزين المحلي ومسار التصدير والاستيراد.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { localCounts } from '../../lib/local/db.mjs';
import { persistStorage } from '../../lib/local/opfs.mjs';

export default function LocalSettingsCard() {
  const [counts, setCounts] = useState(null);
  const [storage, setStorage] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [totals, state] = await Promise.all([localCounts(), persistStorage()]);
        if (!alive) return;
        setCounts(totals);
        setStorage(state);
      } catch {
        /* مفيش دعم: الكارت بيقول الحالة من غير أرقام */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="card stack" data-testid="settings-local-card">
      <div className="row__title">الوضع المحلي</div>
      <p className="small">
        {counts
          ? counts.subjects + ' مادة و' + counts.sources + ' محاضرة على الجهاز ده، ومالهمش نسخة على السيرفر.'
          : 'بنقرا المكتبة المحلية…'}
      </p>
      <p className="small">
        {storage
          ? storage.persisted
            ? 'التخزين مستقر (المتصفح وعد مايمسحوش لوحده).'
            : 'التخزين مش مستقر: مسح بيانات الموقع بيمسح المكتبة المحلية.'
          : ''}
      </p>
      <Link className="btn btn--secondary btn--sm" href="/local/backup">
        تصدير واستيراد المكتبة
      </Link>
    </div>
  );
}
