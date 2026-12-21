import Link from 'next/link';
import { AppShell } from '../../components/shell';

export const dynamic = 'force-dynamic';

const STORED = [
  ['حسابك', 'الاسم والإيميل (profiles, team_members). كلمة السر متخزنة مشفّرة عند مزوّد الدخول، ومابنشوفهاش.'],
  ['محاضراتك', 'نص الصفحات اللي استخرجته (المحاضرات والصفحات والمقاطع) والمحاضرات اللي رفعتها أو ربطتها من درايف.'],
  ['اللي اتولد من المحاضرات', 'الأسئلة والبطاقات والمقالي والخريطة والملخصات (artifacts, flashcards, quiz_questions, concepts, digests).'],
  ['مذاكرتك', 'الجلسات والمحاولات والإجابات (study_sessions, attempts, exams, pre_exam_sessions, pomodoro_sessions, plan_items, weak_points).'],
  ['الشات', 'الأسئلة والردود والاقتباسات (chat_sessions, chat_messages).'],
  ['التذكير', 'اشتراك الإشعارات بتاع المتصفح: عنوان الاشتراك ومفاتيحه (push_subscriptions).'],
  ['الاستخدام', 'عدد الطلبات والتوكنز لكل موديل عشان الحصة (model_usage, usage_log, model_events).'],
];

const LEAVES = [
  'نص اللي بتسأل عنه + المقاطع المختارة من محاضراتك بيتبعتوا لمزوّد الموديل (Google أو Groq) عشان يكتب الرد. مش بيتبعت حسابك ولا إيميلك.',
  'الصفحات المصوّرة بتتبعت لمزوّد الموديل في مسار القراءة (OCR) عشان يطلع النص.',
  'ملفاتك في درايف بتتقرأ بصلاحية الربط اللي إنت وافقت عليها، وبس للملفات اللي بتختارها.',
  'الإشعارات بتمر على خدمة الـpush بتاعة المتصفح.',
];

const NEVER = [
  'مفيش بيع ولا مشاركة لبياناتك مع أي طرف تالت غير المزوّدين اللي فوق.',
  'مفيش تتبّع إعلانات ولا تحليلات طرف تالت جوه التطبيق.',
  'مفيش تدريب موديلات على محتوى محاضراتك من عندنا.',
];

function List({ items }) {
  return (
    <ul className="list">
      {items.map((item, i) => {
        const [title, body] = Array.isArray(item) ? item : [null, item];
        return (
          <li key={i} className="list__row">
            <span className="list__main">
              {title ? <div className="row__title">{title}</div> : null}
              <div className="row__sub">{body}</div>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default function PrivacyPage() {
  return (
    <AppShell crumb="الخصوصية" title="الخصوصية">
      <Link className="btn btn--ghost" href="/settings">
        رجوع للإعدادات
      </Link>
      <section className="card">
        <div className="card__title">اللي بيتخزن على السيرفر</div>
        <List items={STORED} />
      </section>
      <section className="card">
        <div className="card__title">اللي بيطلع برّه</div>
        <List items={LEAVES} />
      </section>
      <section className="card">
        <div className="card__title">اللي مابنعملهوش</div>
        <List items={NEVER} />
      </section>
    </AppShell>
  );
}
