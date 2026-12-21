// «تكملة الناقص»: بعد ما فولدر درايف يتستورد، بنقول إيه اللي لسه ناقص
// في محاضراته — استخراج واقف، أو محاضرة من غير كويز/كروت — وبنكمّله.
import { query } from './db.mjs';
import { extractSource } from './extract.mjs';

const titleOf = (name) => String(name || '').replace(/\.pdf$/i, '').trim();

export async function folderGaps({ userId, teamId, fileNames = [] }) {
  const titles = fileNames.map(titleOf).filter(Boolean);
  if (!titles.length) return { sources: [], imported: 0, gaps: [] };

  const sources = await query(
    `select s.id, s.title, s.status, s.page_count,
            (select count(*)::int from artifacts a where a.source_id = s.id and a.kind = 'quiz' and a.status = 'done') as quizzes,
            (select count(*)::int from artifacts a where a.source_id = s.id and a.kind = 'flashcards' and a.status = 'done') as cards
       from sources s
      where s.team_id = $1 and (s.scope = 'team' or s.owner_id = $2)
        and s.title = any($3::text[])`,
    [teamId, userId, titles],
  );

  const gaps = sources.map((s) => {
    const needs = [];
    if (s.status === 'failed' || s.status === 'ocr_needed') needs.push('extract');
    else if (!s.page_count) needs.push('extract');
    if (!s.quizzes) needs.push('quiz');
    if (!s.cards) needs.push('cards');
    return { id: s.id, title: s.title, status: s.status, pages: s.page_count, needs };
  });

  return { sources, imported: sources.length, gaps: gaps.filter((g) => g.needs.length) };
}

// التنفيذ: إعادة الاستخراج بنشتغل من غير مفتاح. الكويز والكروت محتاجين مفتاح،
// فبنرجّعهم في قايمة منفصلة بدل ما نفشل بصمت.
export async function fillGaps({ userId, teamId, fileNames = [] }) {
  const { gaps } = await folderGaps({ userId, teamId, fileNames });
  let reExtracted = 0;
  let needsKey = 0;
  for (const gap of gaps) {
    if (gap.needs.includes('extract')) {
      try {
        await extractSource({ sourceId: gap.id });
        reExtracted += 1;
      } catch {
        /* الحالة بتتسجل على المحاضرة */
      }
    }
    if (gap.needs.includes('quiz') || gap.needs.includes('cards')) needsKey += 1;
  }
  return { ok: true, reExtracted, needsKey, gaps: gaps.length };
}
