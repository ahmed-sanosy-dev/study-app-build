// منطق التصحيح والحساب: نقي، شغال على السيرفر وفي المتصفح بنفس الكود.
// القاعدة: الاختيار وصح/خطأ بيتصححوا أوتوماتيك، والسؤال القصير بيعلّمه صاحبه
// (مفيش نداء موديل في التصحيح، التكلفة صفر).

export function normalizeAnswer(value) {
  return String(value ?? '')
    .replace(/\u0640/g, '')
    .replace(/[\u064B-\u0652\u0670]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[.،,؛;:!?؟"']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// بيرجّع true/false للسؤال اللي بيتصحح لوحده، وnull للسؤال القصير.
export function autoGrade(question, answer) {
  if (!question) return false;
  if (question.type === 'mcq' || question.type === 'truefalse') {
    return normalizeAnswer(answer) === normalizeAnswer(question.answer);
  }
  return null;
}

// مفتاح السؤال: رقمه في القاعدة على السيرفر، أو موضعه في الوضع المحلي (الأسئلة مش متخزنة على السيرفر).
export function questionKey(question, index) {
  return question?.id !== null && question?.id !== undefined ? String(question.id) : 'p' + (index + 1);
}

export function gradeAnswers({ questions, answers = {} }) {
  return (questions || []).map((question, index) => {
    const key = questionKey(question, index);
    const given = answers?.[key] ?? {};
    const auto = autoGrade(question, given.answer);
    return {
      questionId: key,
      page: Number(question.page_number ?? question.pageNumber),
      concept: String(question.concept || '').trim(),
      type: question.type,
      answer: String(given.answer ?? ''),
      correct: auto === null ? given.selfCorrect === true : auto,
      graded: auto === null ? 'self' : 'auto',
    };
  });
}

export function summarize(rows) {
  const list = rows || [];
  const total = list.length;
  const correct = list.filter((row) => row.correct).length;
  const byConcept = new Map();
  for (const row of list) {
    const key = row.concept || 'من غير مفهوم';
    const cell = byConcept.get(key) || { concept: key, total: 0, correct: 0 };
    cell.total += 1;
    if (row.correct) cell.correct += 1;
    byConcept.set(key, cell);
  }
  const concepts = [...byConcept.values()]
    .map((cell) => ({ ...cell, pct: cell.total ? Math.round((cell.correct / cell.total) * 100) : 0 }))
    .sort((a, b) => a.pct - b.pct || b.total - a.total || a.concept.localeCompare(b.concept));
  const byPage = new Map();
  for (const row of list) {
    if (row.correct) continue;
    const page = Number(row.page);
    if (!Number.isFinite(page) || page <= 0) continue;
    byPage.set(page, (byPage.get(page) || 0) + 1);
  }
  const pages = [...byPage.entries()]
    .map(([page, misses]) => ({ page, misses }))
    .sort((a, b) => b.misses - a.misses || a.page - b.page);
  return { total, correct, pct: total ? Math.round((correct / total) * 100) : 0, concepts, pages };
}
