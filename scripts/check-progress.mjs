// بوابة المرحلة ٧: نسبة الصح لكل مفهوم، والصفحات اللي محتاجة مراجعة، ومحاولة واحدة بتتحدّث.
// بتشتغل بمزود وهمي (من غير أي نداء حقيقي) وبتقرا اللي اتخزن في القاعدة نفسه.
import fs from 'node:fs';
import path from 'node:path';
import { asUser, query } from '../lib/db.mjs';
import { extractPdf } from '../lib/pdf.js';
import { generateForSource, readStored } from '../lib/generate.mjs';
import { readAttempt, saveAttempt } from '../lib/progress.mjs';
import { gradeAnswers, questionKey, summarize } from '../lib/progress-core.mjs';
import { setProviderOverride, clearProviderOverride } from '../lib/models/providers.mjs';
import { clearCache } from '../lib/models/quota.mjs';

const problems = [];
const ok = (line) => console.log('prog: ' + line);
const fail = (line) => {
  problems.push(line);
  console.error('prog: FAIL — ' + line);
};

const FIXTURES = path.join(process.cwd(), 'test', 'fixtures');

let calls = 0;
setProviderOverride(async () => {
  calls++;
  return {
    ok: true,
    text: JSON.stringify({
      summary: 'ملخص',
      explanation: 'شرح',
      questions: [
        { type: 'mcq', prompt: 'سؤال ١', choices: ['أ', 'ب', 'ج', 'د'], answer: 'ب', concept: 'مفهوم أ', page_number: 1, explanation: 'لأن ب' },
        { type: 'truefalse', prompt: 'سؤال ٢', answer: 'صح', concept: 'مفهوم أ', page_number: 2, explanation: 'صح' },
        { type: 'mcq', prompt: 'سؤال ٣', choices: ['أ', 'ب', 'ج', 'د'], answer: 'ج', concept: 'مفهوم ب', page_number: 3, explanation: 'لأن ج' },
        { type: 'short', prompt: 'سؤال ٤', answer: 'الإجابة النموذجية', concept: 'مفهوم ب', page_number: 3, explanation: 'شرح' },
      ],
    }),
    tokensIn: 500,
    tokensOut: 300,
  };
});

const stamp = Date.now().toString(36);
const title = 'prog-check-' + stamp;

async function cleanup() {
  const rows = await query('select id from sources where title = $1', [title]);
  for (const row of rows) {
    await query('delete from weak_points where source_id = $1', [row.id]);
    await query('delete from study_sessions where source_id = $1', [row.id]);
  }
  await query('delete from sources where title = $1', [title]);
}

try {
  await query('delete from model_usage');
  await query('delete from model_events');
  clearCache();
  const subject = (await query('select id, team_id, owner_id from subjects limit 1'))[0];
  if (!subject) throw new Error('مفيش مادة في قاعدة التطوير');
  const userId = subject.owner_id;

  const parsed = await extractPdf(fs.readFileSync(path.join(FIXTURES, 'text-lecture.pdf')));
  const created = await query(
    `insert into sources (subject_id, team_id, owner_id, scope, title, kind, page_count, status)
     values ($1,$2,$3,'team',$4,'pdf',$5,'extracted') returning id`,
    [subject.id, subject.team_id, subject.owner_id, title, parsed.pages.length],
  );
  const sourceId = created[0].id;
  for (const page of parsed.pages) {
    await query('insert into pages (source_id, number, text) values ($1,$2,$3)', [sourceId, page.number, page.text]);
  }

  const quiz = await asUser(userId, () => generateForSource({ sourceId, level: 'standard', keys: { gemini: 'x', groq: 'x' } }));
  if (!quiz.ok) throw new Error('التوليد الوهمي ماشتغلش');
  const stored = await readStored({ sourceId, level: 'standard' });
  const questions = stored?.questions || [];
  if (questions.length !== 4) throw new Error('الكويز المخزّن فيه ' + questions.length + ' سؤال مش ٤');
  const byType = (type) => questions.filter((q) => q.type === type);

  // ---------- 1) الحساب: مفهوم وصفحات ----------
  const pure = summarize(gradeAnswers({
    questions: [
      { id: 1, type: 'mcq', answer: 'ب', concept: 'أ', page_number: 1 },
      { id: 2, type: 'truefalse', answer: 'صح', concept: 'أ', page_number: 2 },
      { id: 3, type: 'mcq', answer: 'ج', concept: 'ب', page_number: 3 },
    ],
    answers: { 1: { answer: 'ب' }, 2: { answer: 'خطأ' }, 3: { answer: 'أ' } },
  }));
  const conceptA = pure.concepts.find((cell) => cell.concept === 'أ');
  const conceptB = pure.concepts.find((cell) => cell.concept === 'ب');
  if (conceptA?.pct !== 50) fail('نسبة المفهوم أ ' + conceptA?.pct + ' مش ٥٠');
  else ok('نسبة المفهوم أ ٥٠٪ (١ من ٢)');
  if (conceptB?.pct !== 0) fail('نسبة المفهوم ب ' + conceptB?.pct + ' مش ٠');
  else ok('نسبة المفهوم ب ٠٪');
  if (pure.pages.map((row) => row.page).join(',') !== '2,3') fail('الصفحات الغلط: ' + JSON.stringify(pure.pages));
  else ok('الصفحات اللي فيها أخطاء: ٢ و٣');

  // ---------- 1ب) كل سؤال لازم يقع في مفهوم، ومجموع الأعداد = عدد الأسئلة ----------
  const conceptSum = pure.concepts.reduce((sum, cell) => sum + cell.total, 0);
  if (conceptSum !== pure.total) fail('مجموع أعداد المفاهيم ' + conceptSum + ' مش عدد الأسئلة ' + pure.total);
  else ok('مجموع أعداد المفاهيم = عدد الأسئلة (' + conceptSum + ')');
  if (pure.concepts.some((cell) => !cell.total)) fail('فيه مفهوم من غير أسئلة في القائمة');

  // ---------- 2) الحفظ: محاولة واحدة، والنتيجة القديمة محفوظة ----------
  const answers = {};
  for (const q of questions) {
    if (q.type === 'mcq') answers[q.id] = { answer: q.answer };
    else if (q.type === 'truefalse') answers[q.id] = { answer: 'خطأ' };
    else answers[q.id] = { answer: 'إجابتي', selfCorrect: false };
  }
  const first = await asUser(userId, () => saveAttempt({ sourceId, level: 'standard', answers, userId }));
  if (!first.ok) fail('الحفظ فشل: ' + (first.code || ''));
  const mcqCount = byType('mcq').length;
  const expectedFirst = Math.round((mcqCount / questions.length) * 100);
  if (first.pct !== expectedFirst) fail('النتيجة الأولى ' + first.pct + ' مش ' + expectedFirst);
  else ok('النتيجة الأولى ' + first.pct + '٪ (الاختيار صح، وصح/خطأ وقصير غلط)');
  const callsBefore = calls;
  const second = await asUser(userId, () => saveAttempt({ sourceId, level: 'standard', answers, userId }));
  if (calls !== callsBefore) fail('الحفظ نادى موديل (' + (calls - callsBefore) + ' نداء)');
  else ok('التصحيح مافيهوش أي نداء موديل');
  const sessions = await query('select id, score, previous_score, updated_at from study_sessions where source_id = $1', [sourceId]);
  if (sessions.length !== 1) fail('عدد المحاولات ' + sessions.length + ' مش واحدة');
  else ok('محاولة واحدة بس بعد الحفظ مرتين');
  if (Number(sessions[0].previous_score) !== first.pct) fail('النتيجة القديمة مش محفوظة: ' + sessions[0].previous_score);
  else ok('النتيجة القديمة محفوظة (' + sessions[0].previous_score + '٪)');
  const attemptRows = await query('select count(*)::int as n from attempts where session_id = $1', [sessions[0].id]);
  if (attemptRows[0].n !== questions.length) fail('صفوف الإجابات ' + attemptRows[0].n + ' مش ' + questions.length);
  else ok('صف لكل سؤال من غير تكرار (' + attemptRows[0].n + ')');
  if (second.pct !== first.pct) fail('إعادة الحفظ غيّرت النتيجة');
  if (second.previousScore !== first.pct) fail('الرد بعد الحفظ مش بيقول النتيجة القديمة: ' + JSON.stringify(second.previousScore));
  else ok('الرد بعد الحفظ بيقول النتيجة القديمة (' + second.previousScore + '٪)');
  if (second.score !== second.pct) fail('الرد بعد الحفظ مش بيقول النتيجة الحالية');

  // ---------- 2ب) الصفحات المتخزنة: نفس صفحة السؤال الغلط ----------
  const wrongRows = gradeAnswers({ questions, answers }).filter((row) => !row.correct);
  const expectedPages = [...new Set(wrongRows.map((row) => row.page))].sort((a, b) => a - b);
  const weakFirst = await query(
    'select page_number, owner_id, state from weak_points where source_id = $1 order by page_number',
    [sourceId],
  );
  const gotPages = weakFirst.map((row) => row.page_number);
  if (gotPages.join(',') !== expectedPages.join(',')) {
    fail('الصفحات المتخزنة ' + JSON.stringify(gotPages) + ' مش صفحات الأسئلة الغلط ' + JSON.stringify(expectedPages));
  } else ok('الصفحات المتخزنة هي نفس صفحات الأسئلة الغلط (' + gotPages.join('، ') + ')');
  if (weakFirst.some((row) => row.owner_id !== userId)) fail('فيه صف صفحة مش لصاحب المحاضرة');
  else ok('صفوف الصفحات لصاحب المحاضرة بس');
  const badState = weakFirst.filter((row) => !['weak', 'learning', 'known'].includes(row.state));
  if (badState.length) fail('حالة غير معروفة في الصفحات: ' + JSON.stringify(badState));
  else ok('حالة الصفحة ' + JSON.stringify(weakFirst[0]?.state ?? null));

  // ---------- 3) السيرفر مش بيثق في العميل ----------
  const wrongMcq = byType('mcq')[0];
  const cheat = await asUser(userId, () => saveAttempt({
    sourceId,
    level: 'standard',
    answers: { [wrongMcq.id]: { answer: 'إجابة غلط', correct: true, selfCorrect: true } },
    userId,
  }));
  const storedCheat = await query('select correct from attempts where session_id = $1 and item_id = $2', [sessions[0].id, wrongMcq.id]);
  if (storedCheat[0]?.correct !== false) fail('السيرفر قبل تصحيح العميل لسؤال اختيار');
  else ok('السيرفر رفض تصحيح العميل لسؤال الاختيار');

  // ---------- 4) السؤال القصير بإيد الطالب ----------
  const shortQ = byType('short')[0];
  const shortWrong = await asUser(userId, () => saveAttempt({
    sourceId, level: 'standard', userId,
    answers: { [shortQ.id]: { answer: shortQ.answer, selfCorrect: false } },
  }));
  const shortRight = await asUser(userId, () => saveAttempt({
    sourceId, level: 'standard', userId,
    answers: { [shortQ.id]: { answer: shortQ.answer, selfCorrect: true } },
  }));
  if (shortRight.correct !== shortWrong.correct + 1) fail('علامة الطالب على السؤال القصير مش مؤثرة');
  else ok('السؤال القصير بيتحسب بعلامة الطالب');

  // ---------- 5) الصفحات: بتتمسح لما تتصلح ----------
  const allRight = {};
  for (const q of questions) {
    allRight[q.id] = q.type === 'short' ? { answer: 'أي حاجة', selfCorrect: true } : { answer: q.answer };
  }
  const perfect = await asUser(userId, () => saveAttempt({ sourceId, level: 'standard', answers: allRight, userId }));
  if (perfect.pct !== 100) fail('النتيجة الكاملة ' + perfect.pct + ' مش ١٠٠');
  else ok('كل الإجابات صح = ١٠٠٪');
  const storedConcepts = (perfect.concepts || []).reduce((sum, cell) => sum + cell.total, 0);
  if (storedConcepts !== questions.length) {
    fail('مفاهيم المحاولة المتخزنة بتجمع ' + storedConcepts + ' مش ' + questions.length);
  } else ok('مفاهيم المحاولة المتخزنة بتجمع كل الأسئلة (' + storedConcepts + ')');
  const weak = await query('select page_number from weak_points where source_id = $1', [sourceId]);
  if (weak.length) fail('صفحات ضعيفة فضلت بعد ما كل حاجة بقت صح: ' + JSON.stringify(weak));
  else ok('قائمة الصفحات فضيت بعد التصحيح');

  // ---------- 6ب) مسار الطالب الحقيقي: توليد جديد ← إجابة على طول ← إرسال ----------
  // المفاتيح هنا هي اللي اللوحة بتستخدمها لحظة التوليد (بدون ريفريش)، فلازم تتطابق مع
  // اللي السيرفر هيصححه. لو رجعت من غير ids، كل الإجابات بتتخزن فاضية والنتيجة صفر.
  const fresh = await asUser(userId, () => generateForSource({ sourceId, level: 'light', keys: { gemini: 'x', groq: 'x' } }));
  if (!fresh.ok) {
    fail('التوليد الجديد فشل: ' + (fresh.reason || fresh.code || ''));
  } else {
    const idsOk = fresh.questions.every((q) => q.id !== null && q.id !== undefined);
    if (!idsOk) fail('الأسئلة اللي رجعت من التوليد من غير ids');
    else ok('التوليد بيرجّع الأسئلة بأرقامها (' + fresh.questions.length + ')');
    const storedIds = new Set((await query(
      `select q.id::text as id from quiz_questions q
       join artifacts a on a.id = q.artifact_id
       where a.source_id = $1`,
      [sourceId],
    )).map((row) => row.id));
    const missing = fresh.questions.filter((q) => !storedIds.has(String(q.id)));
    if (missing.length) fail('فيه ' + missing.length + ' سؤال راجع برقم مش موجود في المخزن');

    const panelAnswers = {};
    fresh.questions.forEach((question, index) => {
      const key = questionKey(question, index);
      panelAnswers[key] = question.type === 'short'
        ? { answer: 'إجابة الطالب', selfCorrect: true }
        : { answer: question.answer };
    });
    const freshSave = await asUser(userId, () => saveAttempt({ sourceId, level: 'light', answers: panelAnswers, userId }));
    if (!freshSave.ok) {
      fail('حفظ إجابات التوليد الجديد اترفض: ' + (freshSave.code || ''));
    } else {
      const session = (await query(
        "select id, score from study_sessions where source_id = $1 and coalesce(level,'') = 'light'",
        [sourceId],
      ))[0];
      const rowsSaved = await query('select answer, correct from attempts where session_id = $1', [session.id]);
      const empty = rowsSaved.filter((row) => String(row.answer || '').trim().length === 0);
      if (empty.length) fail('فيه ' + empty.length + ' إجابة متخزنة فاضية بعد التوليد الجديد');
      else ok('كل الإجابات المتخزنة فيها نص (' + rowsSaved.length + ')');
      const correctGiven = rowsSaved.filter((row) => row.correct).length;
      if (Number(session.score) !== Math.round((correctGiven / rowsSaved.length) * 100)) {
        fail('النتيجة ' + session.score + ' مش زي عدد الإجابات الصح ' + correctGiven + ' من ' + rowsSaved.length);
      } else ok('النتيجة = عدد الإجابات الصح (' + correctGiven + ' من ' + rowsSaved.length + ')');
      if (Number(session.score) === 0) fail('النتيجة صفر على إجابات كلها صح');
    }
  }

  // ---------- 6) القراءة بترجع نفس الحاجة ----------
  const read = await asUser(userId, () => readAttempt({ sourceId, level: 'standard', userId }));
  if (!read.attempt) fail('قراءة المحاولة رجعت فاضي');
  else if (read.attempt.score !== 100) fail('النتيجة المقروءة ' + read.attempt.score);
  else ok('قراءة المحاولة رجعت النتيجة ' + read.attempt.score + '٪ و' + read.attempt.concepts.length + ' مفهوم');
} catch (err) {
  fail('الفحص وقع: ' + String(err?.message || err));
} finally {
  clearProviderOverride();
  await cleanup();
}

if (problems.length) {
  console.error('prog: ' + problems.length + ' مشكلة');
  process.exit(1);
}
console.log('prog: ok — النسبة لكل مفهوم، والصفحات اللي محتاجة مراجعة، ومحاولة واحدة بتتحدّث من غير نداء موديل');
process.exit(0);
