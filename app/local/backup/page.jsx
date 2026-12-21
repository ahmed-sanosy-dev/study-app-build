import Link from 'next/link';
import { AppShell } from '../../../components/shell';
import LocalBackupPanel from '../../../components/local/local-backup-panel';

export const dynamic = 'force-dynamic';

export default function BackupPage() {
  return (
    <AppShell title="نسخة المكتبة" crumb="على الجهاز" back="/library">
      <div className="desk-grid">
        <div className="desk-col desk-col--main stack">
          <LocalBackupPanel />
        </div>
        <div className="desk-col desk-col--aside stack">
          <div className="card">
            <div className="row__title">ليه النسخة دي مهمة</div>
            <p className="small mt-3">
              المكتبة المحلية مالهاش نسخة على السيرفر. الملف اللي بيطلع من هنا هو النسخة الوحيدة اللي تتنقل بيها
              لجهاز تاني أو ترجع بيها لو بيانات الموقع اتمسحت.
            </p>
          </div>
          <Link className="btn btn--ghost btn--block" href="/library">
            رجوع للمكتبة
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
