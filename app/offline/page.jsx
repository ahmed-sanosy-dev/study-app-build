import { AppShell } from '../../components/shell';
import { CheckIcon, OfflineIcon } from '../../components/icons';
import RetryButton from './retry';

export const metadata = {
  title: 'مفيش نت',
  description: 'التطبيق فتح من غير اتصال.',
};

// القشرة اللي بتظهر لما الجهاز يبقى من غير نت. الـservice worker بيحفظ الصفحة دي
// وكل ملفاتها أول ما التطبيق يتسطّب، فبتفتح من الكاش بدل صفحة خطأ من المتصفح.
export default function OfflinePage() {
  return (
    <AppShell title="مفيش نت" offlineNotice={false}>
      <div className="desk-grid">
        <div className="desk-col desk-col--main stack">
          <div className="card card--raised">
            <div className="empty">
              <img className="app-icon" src="/icons/icon-192.png" alt="" width="76" height="76" />
              <div className="empty__title">مفيش نت دلوقتي</div>
              <div className="empty__line">
                التطبيق فتح من غير اتصال. الصفحات اللي زرتها قبل كده بتفتح من الجهاز زي ما هي،
                والباقي هيرجع أول ما النت يرجع.
              </div>
              <RetryButton />
            </div>
          </div>

          <section className="section">
            <div className="section__head">
              <h2>إيه اللي شغال وإيه اللي لأ</h2>
            </div>
            <div className="card card--flush">
              <div className="row row--flat">
                <span className="icon-circle icon-circle--sm">
                  <CheckIcon />
                </span>
                <div className="row__text">
                  <div className="row__title">الصفحات اللي زرتها</div>
                  <div className="row__sub">بتفتح من آخر نسخة كانت مفتوحة على الجهاز.</div>
                </div>
              </div>
              <div className="row row--flat">
                <span className="icon-circle icon-circle--sm">
                  <OfflineIcon />
                </span>
                <div className="row__text">
                  <div className="row__title">الرفع وقراءة الصفحات</div>
                  <div className="row__sub">محتاجين نت، وأي تغيير بيتحفظ على السيرفر.</div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
