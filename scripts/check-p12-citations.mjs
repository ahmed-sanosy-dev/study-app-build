// فحص مطابقة المراجع: لازم يستحيل إن المرجع يطلع من غير المقطع اللي اتبعت للموديل.
// بيستخدم مقاطع حقيقية من القاعدة، وبيدير عليها نصوص إجابات مختلفة.
import { asUser } from '../lib/db.mjs';
import { resolveScope, findExcerptsInScope, matchCitations } from '../lib/chat.mjs';

const userId = process.argv[2];
const teamId = process.argv[3];
const subjectId = process.argv[4] || null;

const out = await asUser(userId, async () => {
  const ids = await resolveScope({ userId, teamId, subjectId });
  const excerpts = await findExcerptsInScope({ sourceIds: ids, question: 'البطين الأيسر' });
  return excerpts;
});

const cases = [
  {
    name: 'مرجع لصفحة اتبعتت فعلًا',
    text: 'البطين الأيسر أقوى حجرة [محاضرة 1 — القلب — صفحة 2].',
    expect: 1,
  },
  {
    name: 'رقم صفحة مش موجود في القاعدة خالص',
    text: 'الحقائق دي من [صفحة 99].',
    expect: 0,
  },
  {
    name: 'صفحة موجودة في المحاضرة بس مش من المقاطع اللي اتبعتت',
    text: 'شوف [صفحة 1] فيها تعريف القلب.',
    expect: 0,
  },
  {
    name: 'نفس الصفحة مكررة تلات مرات',
    text: 'صفحة 2 ... وكمان صفحة 2 ... وأخيرًا صفحة 2.',
    expect: 1,
  },
  {
    name: 'إجابة من غير أي مرجع',
    text: 'القلب عضلة بتضخ الدم.',
    expect: 0,
  },
];

const results = cases.map((c) => {
  const got = matchCitations({ excerpts: out, text: c.text });
  return { case: c.name, expected: c.expect, got: got.length, pass: got.length === c.expect, refs: got.map((g) => `${g.title} — صفحة ${g.page}`) };
});

console.log(JSON.stringify({ excerpts_sent: out.map((e) => `${e.source_title} — صفحة ${e.page_number}`), results, all_pass: results.every((r) => r.pass) }, null, 2));
process.exit(0);
