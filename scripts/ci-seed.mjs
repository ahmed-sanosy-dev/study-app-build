// بيانات القياس على الـCI: مستخدم + مادة + محاضرة 3 صفحات. idempotent.
import { query } from '../lib/db.mjs';
import { createUser } from '../lib/users.mjs';
import { bootstrapUser } from '../lib/bootstrap.mjs';

const email = (process.env.CHECK_EMAIL || 'ci@test.local').toLowerCase();
const password = process.env.CHECK_PASS || 'testtest12';
const first = async (sql, params = []) => (await query(sql, params))[0];

let userId = (await first('select id from local_users where email = $1', [email]))?.id;
if (!userId) userId = await createUser({ email, password, fullName: 'أحمد' });
await bootstrapUser({ userId, fullName: 'أحمد', email });

const teamId = (await first('select team_id from team_members where user_id = $1 limit 1', [userId])).team_id;
let subject = await first('select id from subjects where team_id = $1 and name = $2 limit 1', [teamId, 'CI']);
if (!subject) subject = await first("insert into subjects (team_id, owner_id, name) values ($1,$2,'CI') returning id", [teamId, userId]);

let source = await first('select id from sources where subject_id = $1 limit 1', [subject.id]);
if (!source) {
  source = await first(
    `insert into sources (subject_id, team_id, owner_id, scope, title, page_count, status)
     values ($1,$2,$3,'team','CI lecture',3,'extracted') returning id`,
    [subject.id, teamId, userId]
  );
  for (let n = 1; n <= 3; n++) {
    await query('insert into pages (source_id, number, text) values ($1,$2,$3)', [
      source.id,
      n,
      'صفحة ' + n + ' نص تجريبي للمحاضرة، القلب عضلة مجوفة بتضخ الدم لكل الجسم. '.repeat(2),
    ]);
  }
}
// كروت مراجعة مخزنة: الجلسة بتشتغل من غير مفتاح، فبنزرع ٣ كروت للقطات.
const existingCards = await first("select count(*)::int c from flashcards f join artifacts a on a.id = f.artifact_id where a.source_id = $1", [source.id]);
if (existingCards.c === 0) {
  const art = await first(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, payload, page_count)
     values ($1,$2,$3,'team','flashcards','ar','standard','done',$4,3) returning id`,
    [source.id, teamId, userId, JSON.stringify({ count: 3 })],
  );
  const cards = [
    ['إيه وظيفة القلب؟', 'عضلة مجوفة بتضخ الدم لكل الجسم.', 'القلب', 1],
    ['أقوى حجرة في القلب؟', 'البطين الأيسر، لأنه بيضخ للدورة الكبيرة.', 'الغرف', 2],
    ['وظيفة الصمام الميترالي؟', 'بيمنع رجوع الدم بين الأذين الأيسر والبطين الأيسر.', 'الصمامات', 3],
  ];
  for (const [front, back, concept, page] of cards) {
    await query('insert into flashcards (artifact_id, page_number, front, back, concept) values ($1,$2,$3,$4,$5)', [art.id, page, front, back, concept]);
  }
}

// أسئلة مقالية مخزنة (في artifacts.payload، من غير جدول جديد).
const existingEssays = await first("select count(*)::int c from artifacts where source_id = $1 and kind = 'essay' and status = 'done'", [source.id]);
if (existingEssays.c === 0) {
  const payload = {
    count: 2,
    level: 'standard',
    questions: [
      { question: 'اشرح إزاي القلب بيضخ الدم لكل الجسم.', answer: 'القلب عضلة مجوفة بتنقبض فبتدفع الدم من الأذين للبطين، وبعدها البطين بيقفل الصمامات ويدفع الدم في الشرايين. الاتجاه واحد لأن الصمامات بتمنع الرجوع.', concept: 'القلب', pageNumber: 1 },
      { question: 'ليه البطين الأيسر أقوى من الأيمن؟', answer: 'لأنه بيضخ الدم للدورة الكبيرة اللي فيها كل الجسم، فمحتاج ضغط أعلى من البطين الأيمن اللي بيضخ للرئة بس.', concept: 'الغرف', pageNumber: 2 },
    ],
  };
  await query(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, payload, page_count)
     values ($1,$2,$3,'team','essay','ar','standard','done',$4,3)`,
    [source.id, teamId, userId, JSON.stringify(payload)],
  );
}

// كويز متخزن + امتحان: عشان محاكاة الامتحان تلاقي أسئلة من غير أي مفتاح.
const existingQuiz = await first("select count(*)::int c from quiz_questions q join artifacts a on a.id = q.artifact_id where a.source_id = $1", [source.id]);
if (existingQuiz.c === 0) {
  const art = await first(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, payload, page_count)
     values ($1,$2,$3,'team','quiz','ar','standard','done',$4,3) returning id`,
    [source.id, teamId, userId, JSON.stringify({ count: 4 })],
  );
  const qs = [
    ['mcq', 'إيه وظيفة القلب الأساسية؟', ['ضخ الدم لكل الجسم', 'تنقية الدم', 'تخزين الدم'], 'ضخ الدم لكل الجسم', 'القلب', 1],
    ['mcq', 'أي حجرة بتضخ الدم للدورة الكبيرة؟', ['البطين الأيسر', 'البطين الأيمن', 'الأذين الأيسر'], 'البطين الأيسر', 'الغرف', 2],
    ['truefalse', 'الصمامات بتمنع رجوع الدم.', null, 'صح', 'الصمامات', 3],
    ['short', 'اكتب وظيفة البطين الأيسر.', null, 'بيضخ الدم للدورة الكبيرة', 'الغرف', 2],
  ];
  for (const [type, prompt, choices, answer, concept, page] of qs) {
    await query(
      'insert into quiz_questions (artifact_id, page_number, type, prompt, choices, answer, concept) values ($1,$2,$3,$4,$5,$6,$7)',
      [art.id, page, type, prompt, choices ? JSON.stringify(choices) : null, answer, concept],
    );
  }
}

const existingExam = await first('select id from exams where subject_id = $1 and owner_id = $2 limit 1', [subject.id, userId]);
let exam = existingExam;
if (!exam) {
  exam = await first(
    "insert into exams (subject_id, owner_id, kind, date) values ($1,$2,'final', current_date + 7) returning id",
    [subject.id, userId],
  );
}

// خريطة ذهنية مخزنة (في artifacts.payload) عشان اللقطة من غير مفتاح.
const existingMap = await first("select count(*)::int c from artifacts where source_id = $1 and kind = 'mindmap' and status = 'done'", [source.id]);
if (existingMap.c === 0) {
  const payload = {
    root: 'القلب والدورة الدموية',
    level: 'standard',
    branches: [
      { label: 'تركيب القلب', pageNumber: 1, children: [
        { label: 'أربع حجرات', pageNumber: 1 },
        { label: 'صمامات بتمنع الرجوع', pageNumber: 3 },
      ] },
      { label: 'وظيفة الضخ', pageNumber: 2, children: [
        { label: 'البطين الأيسر أقوى', pageNumber: 2 },
        { label: 'الدورة الكبيرة', pageNumber: 2 },
      ] },
      { label: 'الصمامات', pageNumber: 3, children: [
        { label: 'الميترالي بين الأذين والبطين', pageNumber: 3 },
      ] },
    ],
  };
  await query(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, payload, page_count)
     values ($1,$2,$3,'team','mindmap','ar','standard','done',$4,3)`,
    [source.id, teamId, userId, JSON.stringify(payload)],
  );
}

// محاضرة تانية من غير كروت: عشان لقطة حالة «مفيش كروت ومفيش مفتاح».
let emptySource = await first("select id from sources where subject_id = $1 and title = 'CI lecture 2' limit 1", [subject.id]);
if (!emptySource) {
  emptySource = await first(
    `insert into sources (subject_id, team_id, owner_id, scope, title, page_count, status)
     values ($1,$2,$3,'team','CI lecture 2',2,'extracted') returning id`,
    [subject.id, teamId, userId]
  );
  for (let n = 1; n <= 2; n++) {
    await query('insert into pages (source_id, number, text) values ($1,$2,$3)', [
      emptySource.id,
      n,
      'صفحة ' + n + ' نص تجريبي تاني للفصل التاني من المحاضرة. '.repeat(2),
    ]);
  }
}

// نقطة ضعف مستحقة: عشان قسم «توصيات النهاردة» في الرئيسية يبان بسطرين على الأقل.
await query('delete from weak_points where owner_id = $1 and source_id = $2', [userId, source.id]);
await query(
  `insert into weak_points (source_id, owner_id, page_number, misses, last_seen, due_at, state)
   values ($1,$2,3,3, now() - interval '2 days', now() - interval '1 day', 'weak')`,
  [source.id, userId]
);
// نقطتين كمان مستحقين، عشان صفحة المراجعة المتباعدة تبان بدور كامل مش بكارت واحد.
await query(
  `insert into weak_points (source_id, owner_id, page_number, misses, last_seen, due_at, state)
   values ($1,$2,1,2, now() - interval '3 days', now() - interval '2 days', 'weak'),
          ($1,$2,2,1, now() - interval '1 day', now() - interval '1 hour', 'learning')`,
  [source.id, userId]
);

// إثبات إن تحديثات الإنتاج (0021 و0022) بتنفذ على قاعدة فيها بيانات فعلية.
try {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync('node', ['scripts/reapply-migrations.mjs'], { encoding: 'utf8' });
  // على stderr عشان ملف البذور يفضل JSON نضيف
  console.error('[reapply] ' + out.trim());
  // اختبار سكربت تنفيذ الإنتاج على قاعدة مؤقتة: نجاح + فشل + rollback.
  try {
    const applyTest = execFileSync('node', ['scripts/test-apply-migrations.mjs'], { encoding: 'utf8' });
    console.error('[apply-test] ' + applyTest.trim());
  } catch (err) {
    console.error('[apply-test] FAILED stdout=' + String(err.stdout || '').slice(0, 600));
    console.error('[apply-test] FAILED stderr=' + String(err.stderr || '').slice(0, 600));
    process.exit(1);
  }
} catch (err) {
  console.error('reapply failed: ' + String(err.stdout || '').slice(0, 400) + String(err.stderr || '').slice(0, 400));
  process.exit(1);
}

console.log(JSON.stringify({ email, password, sourceId: source.id, emptySourceId: emptySource.id, examId: exam.id }));
process.exit(0);
