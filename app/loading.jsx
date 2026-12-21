import { ScreenSkeleton } from '../components/states';

// حالة التحميل الحقيقية: Next بيعرضها أثناء تنقل الصفحات اللي بتقرا من القاعدة
export default function Loading() {
  return (
    <div className="app">
      <main className="app__main" style={{ paddingBlockStart: 24 }}>
        <ScreenSkeleton rows={4} />
      </main>
    </div>
  );
}
