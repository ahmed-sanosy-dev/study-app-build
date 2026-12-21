'use client';

import { ErrorState } from '../components/states';

// حالة الخطأ الحقيقية: أي استثناء في شجرة الصفحة بيوصل هنا
export default function Error({ reset }) {
  return (
    <div className="app">
      <main className="app__main" style={{ paddingBlockStart: 24 }}>
        <ErrorState line="حصلت مشكلة وإحنا بنعرض الصفحة دي." retryHref="/" />
        <button className="btn btn--secondary btn--sm mt-3" onClick={() => reset()}>
          جرب تاني
        </button>
      </main>
    </div>
  );
}
