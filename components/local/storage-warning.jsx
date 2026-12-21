// تحذير التخزين المحلي: نفس الكلام في كل شاشة فيها مكتبة محلية.
// من غير الكلام ده، أحمد مش هيعرف إن اللي على الجهاز مالهوش نسخة على السيرفر.
export function StorageWarning({ testId = 'storage-warning' }) {
  return (
    <div className="card card--tint" data-testid={testId}>
      <div className="row__title">المكتبة المحلية على الجهاز ده بس</div>
      <p className="small mt-3">
        المحاضرات والـPDF والنص اللي في الوضع المحلي مالهمش نسخة على السيرفر. لو مسحت بيانات الموقع، أو حذفت
        التطبيق، أو المتصفح ضغط التخزين، بيروحوا. النسخة الاحتياطية مسؤوليتك: صدّر ملف من هنا وخليه في مكان آمن.
      </p>
      <p className="small mt-2">
        الدخول لسه على Supabase، وقراءة الصور الممسوحة بتحصل على السيرفر مرة واحدة وبترجع نص، من غير ما تتخزن.
      </p>
    </div>
  );
}

export default StorageWarning;
