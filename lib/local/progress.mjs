// محاولة الكويز على الجهاز: نفس شكل السيرفر، ونفس منطق التصحيح (progress-core).
// مفيش أي صف بيطلع للسيرفر.
import { localDb, newId } from './db.mjs';
import { gradeAnswers, questionKey, summarize } from '../progress-core.mjs';

export async function saveLocalAttempt({ sourceId, level = 'standard', questions, answers = {} }) {
  const rows = gradeAnswers({ questions, answers });
  if (!rows.length) return { ok: false, code: 'no-questions' };
  const summary = summarize(rows);
  const id = sourceId + ':' + level;
  const existing = await localDb.study_sessions.get(id);
  const session = {
    id,
    sourceId,
    level,
    score: summary.pct,
    previousScore: existing?.score ?? null,
    updatedAt: new Date().toISOString(),
    answers: rows.map((row) => ({ questionId: row.questionId, answer: row.answer, correct: row.correct })),
  };
  await localDb.study_sessions.put(session);
  await localDb.attempts.where('sessionId').equals(id).delete();
  await localDb.attempts.bulkPut(
    rows.map((row) => ({
      id: id + ':' + row.questionId,
      sessionId: id,
      questionId: row.questionId,
      answer: row.answer,
      correct: row.correct,
      page: row.page,
      concept: row.concept,
    })),
  );
  await localDb.weak_points.where('sourceId').equals(sourceId).delete();
  await localDb.weak_points.bulkPut(
    summary.pages.map((page) => ({
      id: sourceId + ':' + page.page,
      sourceId,
      page: page.page,
      misses: page.misses,
      lastSeen: new Date().toISOString(),
    })),
  );
  // نفس السيرفر: الرد نفسه بيقول النتيجة اللي قبلها، مش الصف اللي هيتقرا بعدين بس.
  return { ok: true, sessionId: id, score: summary.pct, previousScore: session.previousScore, updatedAt: session.updatedAt, ...summary, weakPages: summary.pages };
}

export async function readLocalAttempt({ sourceId, level = 'standard' }) {
  const session = await localDb.study_sessions.get(sourceId + ':' + level);
  if (!session) return { ok: true, attempt: null };
  const rows = await localDb.attempts.where('sessionId').equals(session.id).toArray();
  const summary = summarize(rows.map((row) => ({ concept: row.concept, page: row.page, correct: !!row.correct })));
  const weak = await localDb.weak_points.where('sourceId').equals(sourceId).toArray();
  return {
    ok: true,
    attempt: {
      sessionId: session.id,
      score: session.score,
      previousScore: session.previousScore,
      updatedAt: session.updatedAt,
      answers: session.answers || [],
      ...summary,
      weakPages: weak
        .map((row) => ({ page: row.page, misses: row.misses, lastSeen: row.lastSeen }))
        .sort((a, b) => b.misses - a.misses || a.page - b.page),
    },
  };
}

export { questionKey };
