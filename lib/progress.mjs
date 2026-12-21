// محاولة الكويز: بتتخزن على السيرفر، واحدة لكل (محاضرة، مستوى، صاحب)، وبتتحدّث مكانها.
// الصفحات اللي محتاجة مراجعة بتيجي من weak_points، فبتفضل موجودة حتى لو الكويز اتولّد تاني.
import { query } from './db.mjs';
import { readStored } from './generate.mjs';
import { gradeAnswers, summarize } from './progress-core.mjs';

async function findSession({ sourceId, level, userId }) {
  const rows = await query(
    `select id, score, previous_score, updated_at, artifact_id
     from study_sessions
     where source_id = $1 and owner_id = $2 and kind = 'quiz' and coalesce(level,'') = $3
     order by started_at desc limit 1`,
    [sourceId, userId, level],
  );
  return rows[0] || null;
}

export async function saveAttempt({ sourceId, level = 'standard', answers = {}, userId }) {
  const stored = await readStored({ sourceId, level });
  if (!stored) return { ok: false, code: 'no-quiz' };
  const rows = gradeAnswers({ questions: stored.questions, answers });
  if (!rows.length) return { ok: false, code: 'no-questions' };
  // حماية: إجابات مش مربوطة بأسئلة المخزن بتترفض بدل ما تتكتب صفوف فاضية ونتيجة صفر.
  const givenKeys = Object.keys(answers || {});
  const matched = rows.filter((row) => givenKeys.includes(row.questionId)).length;
  const filled = rows.filter((row) => String(row.answer || '').trim().length > 0).length;
  if (!filled) return { ok: false, code: 'blank-answers' };
  if (givenKeys.length && !matched) return { ok: false, code: 'answers-mismatch' };
  const summary = summarize(rows);

  let session = await findSession({ sourceId, level, userId });
  if (session && session.artifact_id && session.artifact_id !== stored.artifactId) {
    // الكويز اتولّد تاني، فإجابات الأسئلة القديمة مالهاش معنى: بنبدأ المحاولة من أول.
    await query('delete from attempts where session_id = $1', [session.id]);
    await query(
      'update study_sessions set score = null, previous_score = null, artifact_id = $2, updated_at = now() where id = $1',
      [session.id, stored.artifactId],
    );
    session = { ...session, score: null };
  }
  if (!session) {
    const created = await query(
      `insert into study_sessions (source_id, owner_id, kind, status, level, artifact_id, score, updated_at, finished_at)
       values ($1,$2,'quiz','done',$3,$4,null,now(),now())
       returning id, score, previous_score, updated_at`,
      [sourceId, userId, level, stored.artifactId],
    );
    session = created[0];
  }

  for (const row of rows) {
    await query(
      `insert into attempts (session_id, owner_id, item_id, answer, correct)
       values ($1,$2,$3,$4,$5)
       on conflict (session_id, item_id) where item_id is not null
       do update set answer = excluded.answer, correct = excluded.correct, created_at = now()`,
      [session.id, userId, row.questionId, row.answer, row.correct],
    );
  }

  await query(
    `update study_sessions
     set previous_score = score, score = $2, updated_at = now(), status = 'done', finished_at = now()
     where id = $1`,
    [session.id, summary.pct],
  );

  // الصفحات: صف لكل صفحة فيها خطأ، واللي بقى صح بيتشال
  await query('delete from weak_points where source_id = $1 and owner_id = $2 and concept_id is null', [sourceId, userId]);
  for (const page of summary.pages) {
    await query(
      // الحالة بتاخد الافتراضي بتاع العمود ('weak')، ومحدش بيحرّكها لـ learning/known لحد دلوقتي.
      `insert into weak_points (source_id, owner_id, page_number, misses, last_seen)
       values ($1,$2,$3,$4,now())`,
      [sourceId, userId, page.page, page.misses],
    );
  }

  // بنقرا الصف تاني بعد التحديث: النتيجة القديمة اللي بقت في العمود هي اللي بتتعرض.
  const fresh = await query('select score, previous_score, updated_at from study_sessions where id = $1', [session.id]);
  const row = fresh[0] || {};
  return {
    ok: true,
    sessionId: session.id,
    score: row.score === null || row.score === undefined ? null : Number(row.score),
    previousScore: row.previous_score === null || row.previous_score === undefined ? null : Number(row.previous_score),
    updatedAt: row.updated_at,
    ...summary,
  };
}

export async function readAttempt({ sourceId, level = 'standard', userId }) {
  const stored = await readStored({ sourceId, level });
  if (!stored) return { ok: false, code: 'no-quiz' };
  const session = await findSession({ sourceId, level, userId });
  if (!session) return { ok: true, attempt: null };
  const rows = await query(
    `select a.item_id as question_id, a.answer, a.correct, q.page_number, q.concept, q.type
     from attempts a
     join quiz_questions q on q.id = a.item_id
     where a.session_id = $1
     order by q.position nulls last, q.id`,
    [session.id],
  );
  const summary = summarize(rows.map((row) => ({
    concept: row.concept || '',
    page: row.page_number,
    correct: !!row.correct,
  })));
  const weak = await query(
    `select page_number, misses, last_seen from weak_points
     where source_id = $1 and owner_id = $2 and concept_id is null
     order by misses desc, page_number`,
    [sourceId, userId],
  );
  return {
    ok: true,
    attempt: {
      sessionId: session.id,
      score: session.score,
      previousScore: session.previous_score,
      updatedAt: session.updated_at,
      answers: rows.map((row) => ({ questionId: row.question_id, answer: row.answer, correct: !!row.correct })),
      ...summary,
      weakPages: weak.map((row) => ({ page: row.page_number, misses: row.misses, lastSeen: row.last_seen })),
    },
  };
}
