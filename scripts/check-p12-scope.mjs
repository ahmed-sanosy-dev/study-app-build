// فحص حقيقي لدوال نطاق الشات على القاعدة نفسها: البحث في أكتر من محاضرة،
// ومطابقة المراجع اللي الموديل بيكتبها بالمقاطع اللي اتبعتتله.
import { asUser } from '../lib/db.mjs';
import { resolveScope, findExcerptsInScope } from '../lib/chat.mjs';

const userId = process.argv[2];
const teamId = process.argv[3];
const subjectId = process.argv[4] || null;
const question = process.argv[5] || 'البطين الأيسر';

const out = await asUser(userId, async () => {
  const ids = await resolveScope({ userId, teamId, subjectId });
  const excerpts = await findExcerptsInScope({ sourceIds: ids, question });
  return { ids, excerpts };
});

const answer = 'البطين الأيسر أقوى حجرة لأنه بيضخ للدورة الكبيرة [محاضرة 1 — القلب — صفحة 2].';
const citations = [];
for (const e of out.excerpts) {
  const re = new RegExp(`صفحة\\s*${e.page_number}(?!\\d)`);
  if (re.test(answer) && !citations.some((c) => c.source_id === e.source_id && c.page === e.page_number)) {
    citations.push({ source_id: e.source_id, title: e.source_title, page: e.page_number });
  }
}

console.log(JSON.stringify({
  scope_sources: out.ids.length,
  excerpts: out.excerpts.map((e) => ({ lecture: e.source_title, page: e.page_number, text: e.text.slice(0, 60) })),
  matched_citations: citations,
}, null, 2));
process.exit(0);
