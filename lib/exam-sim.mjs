// محاكاة الامتحان: بنجمع أسئلة المادة كلها من الكويزات المتخزنة، بنمتحن بيها
// في جلسة واحدة، وبنسجل النتيجة والمحاولات. مفيش موديل هنا: كل الأسئلة موجودة.
import { query } from './db.mjs';

// أسئلة الامتحان: من كل محاضرات المادة، وبعدد محدود.
export async function examQuestions({ examId, userId, limit = 20 }) {
  const exams = await query(
    `select e.id, e.subject_id, e.kind, e.date, e.label, s.name as subject_name
       from exams e join subjects s on s.id = e.subject_id
      where e.id = $1 and e.owner_id = $2`,
    [examId, userId],
  );
  const exam = exams[0];
  if (!exam) return { ok: false, code: 'missing-exam' };

  const rows = await query(
    `select q.id, q.type, q.prompt, q.choices, q.answer, q.explanation, q.concept, q.page_number,
            src.id as source_id, src.title as source_title
       from quiz_questions q
       join artifacts a on a.id = q.artifact_id
       join sources src on src.id = a.source_id
      where src.subject_id = $1 and a.kind = 'quiz' and a.status = 'done'
      order by q.page_number, q.id
      limit $2`,
    [exam.subject_id, limit],
  );

  return {
    ok: true,
    exam,
    questions: rows.map((row, index) => ({
      index,
      id: String(row.id),
      type: row.type,
      prompt: row.prompt,
      choices: Array.isArray(row.choices) ? row.choices : [],
      answer: row.answer || '',
      explanation: row.explanation || '',
      concept: row.concept || 'عام',
      pageNumber: row.page_number,
      sourceId: row.source_id,
      sourceTitle: row.source_title,
    })),
  };
}

// تصحيح الإجابة: الاختيار من متعدد وصح/خطأ بيتصححوا آليًا، والسؤال القصير
// بيتقارن بعد التنضيف، ولو مش مطابق بيتسجل «محتاج مراجعة» مش غلط.
function normalize(value) {
  return String(value || '')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

export function gradeAnswer(question, given) {
  const answer = String(given ?? '').trim();
  if (!answer) return { correct: false, empty: true };
  // السؤال القصير مايتصححش آليًا: مقارنة النص بتظلم إجابة صح مكتوبة بصيغة تانية.
  // بيتعرض مع الإجابة النموذجية ويتحسب «محتاج مراجعة» برّه النتيجة.
  if (question.type === 'short') {
    return { correct: null, needsReview: true };
  }
  return { correct: normalize(answer) === normalize(question.answer) };
}

export async function startSession({ examId, userId }) {
  const built = await examQuestions({ examId, userId });
  if (!built.ok) return built;
  if (!built.questions.length) return { ok: false, code: 'no-questions', exam: built.exam };

  const rows = await query(
    `insert into study_sessions (source_id, owner_id, kind, status, exam_id)
     values (null, $1, 'exam', 'open', $2) returning id, started_at`,
    [userId, examId],
  );
  return {
    ok: true,
    sessionId: rows[0].id,
    startedAt: rows[0].started_at,
    exam: built.exam,
    questions: built.questions,
  };
}

export async function submitSession({ examId, sessionId, userId, answers = {}, seconds = null }) {
  const sessions = await query(
    `select id, owner_id, kind, status, started_at from study_sessions where id = $1 and owner_id = $2`,
    [sessionId, userId],
  );
  const session = sessions[0];
  if (!session) return { ok: false, code: 'missing-session' };
  if (session.status === 'done') return { ok: false, code: 'already-done' };

  // الأسئلة بتتبني من نفس الامتحان اللي الجلسة بدأت بيه.
  const built = await examQuestions({ examId, userId });
  if (!built.ok) return built;

  const results = built.questions.map((question) => {
    const graded = gradeAnswer(question, answers[question.id]);
    return { ...question, given: String(answers[question.id] ?? ''), ...graded };
  });
  const gradedOnes = results.filter((item) => !item.needsReview);
  const correct = gradedOnes.filter((item) => item.correct).length;
  const score = gradedOnes.length ? Math.round((correct / gradedOnes.length) * 100) : null;

  await query('delete from attempts where session_id = $1', [sessionId]);
  for (const item of results) {
    await query(
      `insert into attempts (session_id, owner_id, item_id, answer, correct, source)
       values ($1,$2,$3,$4,$5,'simulation')`,
      [sessionId, userId, Number(item.id), item.given, item.needsReview ? null : !!item.correct],
    );
  }
  await query(
    `update study_sessions set status = 'done', finished_at = now(), score = $2 where id = $1`,
    [sessionId, score],
  );

  return {
    ok: true,
    sessionId,
    score,
    correct,
    graded: gradedOnes.length,
    total: results.length,
    seconds,
    exam: built.exam,
    results: results.map((item) => ({
      id: item.id,
      prompt: item.prompt,
      type: item.type,
      given: item.given,
      answer: item.answer,
      correct: item.needsReview ? null : item.correct,
      needsReview: !!item.needsReview,
      explanation: item.explanation,
      concept: item.concept,
      pageNumber: item.pageNumber,
      sourceTitle: item.sourceTitle,
    })),
  };
}
