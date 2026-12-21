// كل استعلامات المكتبة. الفلترة على الفريق والمالك مكتوبة صريحة هنا،
// وسياسات RLS هي خط الدفاع التاني لو حد كلم الـAPI مباشرة.
import { query } from './db.mjs';

export async function myTeam(userId) {
  const rows = await query(
    "select t.id, t.name, m.role from team_members m join teams t on t.id = m.team_id where m.user_id = $1 order by m.joined_at limit 1",
    [userId]
  );
  return rows[0] || null;
}

export async function listSubjects({ userId, teamId }) {
  return query(
    `select s.*, (select count(*)::int from sources src where src.subject_id = s.id) as source_count
     from subjects s
     where s.team_id = $1 and (s.scope = 'team' or s.owner_id = $2)
     order by s.created_at desc`,
    [teamId, userId]
  );
}

export async function createSubject({ userId, teamId, name, scope, mode = 'server' }) {
  const rows = await query(
    'insert into subjects (team_id, owner_id, scope, name, mode) values ($1,$2,$3,$4,$5) returning *',
    [teamId, userId, scope === 'private' ? 'private' : 'team', String(name || '').trim(), normalizeMode(mode)]
  );
  return rows[0];
}

// ---------- المرحلة 5: وضع المادة ----------

const MODES = new Set(['server', 'local', 'mixed']);

export function normalizeMode(mode) {
  return MODES.has(String(mode)) ? String(mode) : 'server';
}

// مادة بنفس الاسم لنفس المالك في نفس المكتبة (أو نعملها). البحث قبل الإنشاء هو اللي
// بيخلي «حوّل المادة للسيرفر» و«انشر في المكتبة المشتركة» يتنفذوا مرة واحدة.
export async function findOrCreateSubject({ userId, teamId, name, scope, mode = 'server' }) {
  const wanted = scope === 'private' ? 'private' : 'team';
  const clean = String(name || '').trim();
  const found = await query(
    'select * from subjects where team_id = $1 and owner_id = $2 and scope = $3 and name = $4 order by created_at limit 1',
    [teamId, userId, wanted, clean]
  );
  if (found[0]) return { ...found[0], created: false };
  const created = await createSubject({ userId, teamId, name: clean, scope: wanted, mode });
  return { ...created, created: true };
}

export async function setSubjectMode({ userId, teamId, subjectId, mode }) {
  const rows = await query(
    'update subjects set mode = $1, updated_at = now() where id = $2 and team_id = $3 and owner_id = $4 returning id, name, mode, scope',
    [normalizeMode(mode), subjectId, teamId, userId]
  );
  return rows[0] || null;
}

export async function getSubject({ userId, teamId, id }) {
  const rows = await query(
    "select * from subjects where id = $1 and team_id = $2 and (scope = 'team' or owner_id = $3)",
    [id, teamId, userId]
  );
  return rows[0] || null;
}

export async function listSources({ userId, subjectId }) {
  return query(
    `select s.*, (select count(*)::int from pages p where p.source_id = s.id) as pages_stored,
            (select count(*)::int from pages p where p.source_id = s.id and length(trim(p.text)) < 40) as empty_pages
     from sources s
     where s.subject_id = $1 and (s.scope = 'team' or s.owner_id = $2)
     order by s.created_at desc`,
    [subjectId, userId]
  );
}

export async function createSource({ userId, teamId, subjectId, title, scope, checksum, storagePath, status, pageCount }) {
  const rows = await query(
    `insert into sources (subject_id, team_id, owner_id, scope, title, checksum, storage_path, status, page_count)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
    [subjectId, teamId, userId, scope === 'private' ? 'private' : 'team', title, checksum, storagePath, status, pageCount]
  );
  return rows[0];
}

export async function findByChecksum({ subjectId, checksum }) {
  const rows = await query('select * from sources where subject_id = $1 and checksum = $2', [subjectId, checksum]);
  return rows[0] || null;
}

export async function getSourceForUpload({ userId, sourceId }) {
  const rows = await query(
    'select id, team_id, owner_id, subject_id, storage_path, checksum from sources where id = $1 and owner_id = $2',
    [sourceId, userId]
  );
  return rows[0] || null;
}

export async function logUsage({ userId, kind, tokensIn = 0, tokensOut = 0 }) {
  await query('insert into usage_log (owner_id, kind, tokens_in, tokens_out) values ($1,$2,$3,$4)', [userId, kind, tokensIn, tokensOut]);
}

export async function librarySummary({ userId, teamId }) {
  const rows = await query(
    `select
       (select count(*)::int from subjects s where s.team_id = $1 and (s.scope = 'team' or s.owner_id = $2)) as subjects,
       (select count(*)::int from sources src where src.team_id = $1 and (src.scope = 'team' or src.owner_id = $2)) as lectures,
       (select coalesce(sum(src.page_count), 0)::int from sources src where src.team_id = $1 and (src.scope = 'team' or src.owner_id = $2)) as pages`,
    [teamId, userId]
  );
  return rows[0] || { subjects: 0, lectures: 0, pages: 0 };
}

export async function latestSource({ userId, teamId }) {
  const rows = await query(
    `select src.id, src.title, src.page_count, src.status, s.name as subject_name, s.id as subject_id
     from sources src
     join subjects s on s.id = src.subject_id
     where src.team_id = $1 and (src.scope = 'team' or src.owner_id = $2)
     order by src.created_at desc
     limit 1`,
    [teamId, userId]
  );
  return rows[0] || null;
}

export async function todayStudy({ userId }) {
  const rows = await query(
    `select count(*)::int as sessions,
            coalesce(sum(extract(epoch from (coalesce(finished_at, now()) - started_at)) / 60), 0)::int as minutes
     from study_sessions
     where owner_id = $1 and started_at >= date_trunc('day', now())`,
    [userId]
  );
  return rows[0] || { sessions: 0, minutes: 0 };
}

export async function listPlans({ userId }) {
  return query(
    `select p.id, p.generated_at, p.basis, s.name as subject_name,
            (select count(*)::int from plan_items pi where pi.plan_id = p.id) as items,
            (select count(*)::int from plan_items pi where pi.plan_id = p.id and pi.done) as done_items
     from plans p
     left join subjects s on s.id = p.subject_id
     where p.owner_id = $1
     order by p.generated_at desc
     limit 20`,
    [userId]
  );
}

export async function planItems({ userId, planId }) {
  return query(
    `select pi.id, pi.date, pi.activity, pi.minutes, pi.done
     from plan_items pi
     join plans p on p.id = pi.plan_id
     where p.owner_id = $1 and pi.plan_id = $2
     order by pi.date, pi.id
     limit 50`,
    [userId, planId]
  );
}

export async function profileFor({ userId }) {
  const rows = await query('select id, full_name, library_mode, numerals from profiles where id = $1', [userId]);
  return rows[0] || null;
}

// ---------- المحاضرات (المرحلة 2) ----------

export async function getSource({ userId, teamId, id }) {
  const rows = await query(
    `select src.*, subj.name as subject_name,
            (select count(*)::int from pages p where p.source_id = src.id and length(trim(p.text)) < 40) as empty_pages
     from sources src join subjects subj on subj.id = src.subject_id
     where src.id = $1 and src.team_id = $2 and (src.scope = 'team' or src.owner_id = $3)`,
    [id, teamId, userId]
  );
  return rows[0] || null;
}

export async function listSourcePages({ sourceId }) {
  return query(
    'select number, text, ocr_used, needs_review, ocr_confidence, ocr_model from pages where source_id = $1 order by number',
    [sourceId],
  );
}

export async function setSourceStatus({ sourceId, status, pageCount = null }) {
  await query('update sources set status = $1, page_count = coalesce($2, page_count) where id = $3', [status, pageCount, sourceId]);
}

// بنستبدل صفحات المحاضرة كلها مرة واحدة (إعادة الاستخراج بتبدأ من صفحة نضيفة)
export async function replacePages({ sourceId, pages }) {
  await query('delete from pages where source_id = $1', [sourceId]);
  return insertPages({ sourceId, pages });
}

// نفس الإدخال بس من غير ما يمسح الباقي: بيستبدل أرقام الصفحات اللي جاية بس.
// ده اللي بيخلي القراءة تكمّل على دفعات من غير ما تمسح اللي اتقرا.
export async function appendPages({ sourceId, pages }) {
  if (!pages.length) return 0;
  await query('delete from pages where source_id = $1 and number = any($2::int[])', [
    sourceId,
    pages.map((page) => page.number),
  ]);
  return insertPages({ sourceId, pages });
}

async function insertPages({ sourceId, pages }) {
  if (!pages.length) return 0;
  const values = [];
  const params = [];
  pages.forEach((page, i) => {
    values.push(`($1, $${i * 2 + 2}, $${i * 2 + 3})`);
    params.push(page.number, page.text || '');
  });
  const inserted = await query(
    `insert into pages (source_id, number, text) values ${values.join(',')} returning id, number, text`,
    [sourceId, ...params]
  );
  // chunk لكل صفحة فيها نص: أساس البحث بعد كده
  const withText = inserted.filter((row) => (row.text || '').trim().length >= 40);
  for (const row of withText) {
    await query('insert into chunks (page_id, text, tokens) values ($1,$2,$3)', [
      row.id,
      row.text,
      Math.ceil(row.text.length / 4),
    ]);
  }
  return inserted.length;
}

export async function listLibrarySources({ userId, teamId, scope }) {
  const wanted = scope === 'private' ? 'private' : 'team';
  return query(
    `select src.*, subj.name as subject_name,
            (select count(*)::int from pages p where p.source_id = src.id) as pages_stored,
            (select count(*)::int from pages p where p.source_id = src.id and length(trim(p.text)) < 40) as empty_pages
     from sources src join subjects subj on subj.id = src.subject_id
     where src.team_id = $1 and src.scope = $2 and ($2 = 'team' or src.owner_id = $3)
     order by src.created_at desc
     limit 100`,
    [teamId, wanted, userId]
  );
}

export async function listSubjectsScoped({ userId, teamId, scope }) {
  const wanted = scope === 'private' ? 'private' : 'team';
  return query(
    `select s.*, (select count(*)::int from sources src where src.subject_id = s.id) as source_count
     from subjects s
     where s.team_id = $1 and s.scope = $2 and ($2 = 'team' or s.owner_id = $3)
     order by s.created_at desc`,
    [teamId, wanted, userId]
  );
}

// الحذف المتسلسل: الصف بيشيل صفحاته وchunks بتاعته، والملف بيتمسح لما مفيش صف بيشاور عليه
export async function deleteSource({ userId, teamId, sourceId }) {
  const rows = await query(
    'select id, storage_path from sources where id = $1 and team_id = $2 and owner_id = $3',
    [sourceId, teamId, userId]
  );
  const source = rows[0];
  if (!source) return { error: 'مش مسموح' };
  await query('delete from sources where id = $1', [source.id]);
  let orphanFile = null;
  if (source.storage_path) {
    const left = await query('select count(*)::int as n from sources where storage_path = $1', [source.storage_path]);
    if ((left[0]?.n || 0) === 0) orphanFile = source.storage_path;
  }
  return { ok: true, sourceId: source.id, orphanFile };
}

// النقل: نفس الصف بيغيّر مكتبته
export async function moveSource({ userId, sourceId, scope }) {
  const wanted = scope === 'private' ? 'private' : 'team';
  const rows = await query(
    'update sources set scope = $1 where id = $2 and owner_id = $3 returning id, scope',
    [wanted, sourceId, userId]
  );
  return rows[0] || null;
}

// النسخة: صف جديد بيشاور على نفس الملف في التخزين، والصفحات بتتنسخ معاه.
// البصمة بتتساب فاضية عشان فهرس (subject_id, checksum) ميشتكيش من نسخة لنفس الملف.
export async function copySource({ userId, teamId, sourceId, scope }) {
  const wanted = scope === 'private' ? 'private' : 'team';
  const src = await getSource({ userId, teamId, id: sourceId });
  if (!src) return null;
  const rows = await query(
    `insert into sources (subject_id, team_id, owner_id, scope, title, kind, storage_path, checksum, page_count, status, origin_source_id)
     values ($1,$2,$3,$4,$5,$6,$7,null,$8,$9,$10) returning *`,
    [src.subject_id, src.team_id, userId, wanted, src.title, src.kind, src.storage_path, src.page_count, src.status, src.id]
  );
  const copy = rows[0];
  const pages = await query('select number, text, ocr_used from pages where source_id = $1 order by number', [src.id]);
  for (const page of pages) {
    const inserted = await query(
      'insert into pages (source_id, number, text, ocr_used) values ($1,$2,$3,$4) returning id, text',
      [copy.id, page.number, page.text, page.ocr_used]
    );
    if ((page.text || '').trim().length >= 40) {
      await query('insert into chunks (page_id, text, tokens) values ($1,$2,$3)', [
        inserted[0].id,
        page.text,
        Math.ceil(page.text.length / 4),
      ]);
    }
  }
  return copy;
}

// ---------- الامتحانات (المرحلة ١١) ----------
export async function listExams({ userId, teamId }) {
  return query(
    `select e.*, s.name as subject_name
       from exams e
       join subjects s on s.id = e.subject_id
      where e.owner_id = $1 and s.team_id = $2
      order by e.date asc, e.updated_at desc`,
    [userId, teamId]
  );
}

export async function createExam({ userId, teamId, subjectId, kind = 'final', date, label = null }) {
  const rows = await query(
    `insert into exams (subject_id, owner_id, kind, date, label)
     select $1::uuid, $2::uuid, $3, $4::date, $5
      where exists (
        select 1 from subjects s
         where s.id = $1::uuid and s.team_id = $6::uuid and (s.scope = 'team' or s.owner_id = $2::uuid)
      )
     returning *`,
    [subjectId, userId, kind === 'practical' ? 'practical' : 'final', date, label, teamId]
  );
  return rows[0] || null;
}

export async function deleteExam({ userId, examId }) {
  const rows = await query('delete from exams where id = $1::uuid and owner_id = $2::uuid returning id', [
    examId,
    userId,
  ]);
  return rows[0] || null;
}

export async function nearestExam({ userId, teamId }) {
  const rows = await query(
    `select e.*, s.name as subject_name
       from exams e
       join subjects s on s.id = e.subject_id
      where e.owner_id = $1 and s.team_id = $2 and e.date >= current_date
      order by e.date asc
      limit 1`,
    [userId, teamId]
  );
  return rows[0] || null;
}
