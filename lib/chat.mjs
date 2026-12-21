// شات المحاضرة: الرد من صفحات المحاضرة بس، ولو الإجابة مش فيها بيقول «مش موجودة في المحاضرة».
// ولو الموديل نفسه فشل، بيرجع خطأ صريح — مش رد فاضي.
import { query } from './db.mjs';
import { runChain } from './models/chain.mjs';

const NOT_FOUND = 'مش موجودة في المحاضرة';

export async function findExcerpts({ sourceId, question, limit = 6 }) {
  const words = String(question || '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 6);
  if (!words.length) return [];
  const likes = words.map((w) => `%${w}%`);
  const where = likes.map((_, i) => `c.text ilike $${i + 2}`).join(' or ');
  const rows = await query(
    `select p.number as page_number, c.text
       from chunks c join pages p on p.id = c.page_id
      where p.source_id = $1::uuid and (${where})
      order by p.number
      limit $${likes.length + 2}`,
    [sourceId, ...likes, limit]
  );
  return rows;
}


// نطاق الشات: كل المكتبة، أو مادة، أو محاضرة واحدة.
// بيرجع المحاضرات اللي السؤال هيتدور فيها، بنفس قواعد المكتبة (مشتركة أو خاصة بصاحبها).
export async function resolveScope({ userId, teamId, subjectId = null, sourceId = null }) {
  if (sourceId) return [sourceId];
  const rows = await query(
    `select s.id from sources s
      where s.team_id = $1::uuid and (s.scope = 'team' or s.owner_id = $2::uuid)
        and ($3::uuid is null or s.subject_id = $3::uuid)
      order by s.created_at desc limit 60`,
    [teamId, userId, subjectId]
  );
  return rows.map((r) => r.id);
}

// نفس بحث findExcerpts لكن على أكتر من محاضرة، وبيعرف كل مقطع جاي منين.
export async function findExcerptsInScope({ sourceIds, question, limit = 8 }) {
  if (!sourceIds || !sourceIds.length) return [];
  const words = String(question || '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 6);
  if (!words.length) return [];
  const likes = words.map((w) => `%${w}%`);
  const where = likes.map((_, i) => `c.text ilike $${i + 2}`).join(' or ');
  const rows = await query(
    `select s.id as source_id, s.title as source_title, p.number as page_number, c.text
       from chunks c
       join pages p on p.id = c.page_id
       join sources s on s.id = p.source_id
      where p.source_id = any($1::uuid[]) and (${where})
      order by p.number
      limit $${likes.length + 2}`,
    [sourceIds, ...likes, limit]
  );
  return rows;
}

// الرد على سؤال من كل المكتبة: كل مقطع بيتعرف بمحاضرته ورقم صفحته،
// والاقتباسات بترجع مع الرد عشان الشاشة تعرضها كمراجع.
export async function askBookScope({ sourceIds, question, ownerId, keys }) {
  const excerpts = await findExcerptsInScope({ sourceIds, question });
  if (!excerpts.length) {
    return { ok: true, found: false, text: NOT_FOUND, pages: [], citations: [] };
  }
  const context = excerpts
    .map((e) => `[محاضرة: ${e.source_title} — صفحة ${e.page_number}]\n${e.text}`)
    .join('\n\n');
  const system = [
    'انت مساعد بيجاوب من محاضرات الطالب بس.',
    'قواعد:',
    '1) الإجابة من النص اللي اتوصلك بس. ممنوع معلومات عامة.',
    '2) لو الإجابة مش في النص، اكتب بالحرف: «مش موجودة في المحاضرة».',
    '3) بعد كل جملة جاية من نص، حط المرجع بالشكل: [اسم المحاضرة — صفحة N].',
    '4) لو السؤال بيخص أكتر من محاضرة، اذكر المرجع لكل واحدة.',
  ].join('\n');
  const result = await runChain({
    purpose: 'chat',
    request: {
      system,
      text: `سؤال الطالب: ${question}\n\nنص المحاضرات:\n${context}`,
      json: false,
      maxOutputTokens: 800,
      temperature: 0.2,
    },
    interactive: true,
    ownerId,
    sourceId: null,
    keys,
  });
  if (!result.ok) return { ok: false, reason: result.reason || 'model-failed', resumeAt: result.resumeAt || null };
  const text = String(result.text || '').trim();
  if (!text) return { ok: false, reason: 'empty-answer' };

  // المراجع: بنطابق اللي الموديل كتبه مع المقاطع اللي بعتناها، فمفيش مرجع من عندنا.
  const citations = matchCitations({ excerpts, text });
  const found = !text.includes(NOT_FOUND);
  return { ok: true, found, text, pages: [...new Set(citations.map((c) => c.page))], citations };
}


// مطابقة المراجع: المرجع بيتقبل بس لو رقم الصفحة ده كان من المقاطع اللي اتبعتت للموديل
// في نفس المحاضرة. أي رقم برة اللي اتبعت — حتى لو الصفحة موجودة في القاعدة — بيترمي.
export function matchCitations({ excerpts, text }) {
  const citations = [];
  const answer = String(text || '');
  for (const e of excerpts || []) {
    const re = new RegExp(`صفحة\\s*${e.page_number}(?!\\d)`);
    if (!re.test(answer)) continue;
    if (citations.some((c) => c.source_id === e.source_id && c.page === e.page_number)) continue;
    citations.push({ source_id: e.source_id, title: e.source_title, page: e.page_number });
  }
  return citations;
}

export async function ensureSession({ userId, teamId, sourceId = null, kind = 'book' }) {
  const rows = await query(
    `select id from chat_sessions
      where owner_id = $1::uuid and kind = $2 and coalesce(source_id::text,'') = coalesce($3::text,'')
      order by created_at desc limit 1`,
    [userId, kind, sourceId]
  );
  if (rows[0]) return rows[0].id;
  const created = await query(
    `insert into chat_sessions (team_id, owner_id, kind, source_id, title, mode)
     values ($1::uuid, $2::uuid, $3, $4::uuid, $5, $6) returning id`,
    [teamId, userId, kind, sourceId, kind === 'book' ? 'شات مع المحاضرة' : 'شات مع المساعد', kind === 'book' ? 'book-only' : 'general']
  );
  return created[0].id;
}

export async function listMessages({ sessionId }) {
  return query(
    `select id, role, text, pages, found, citations, created_at from chat_messages
      where session_id = $1::uuid order by created_at asc limit 50`,
    [sessionId]
  );
}

export async function askBook({ sourceId, question, ownerId, keys }) {
  const excerpts = await findExcerpts({ sourceId, question });
  if (!excerpts.length) {
    return { ok: true, found: false, text: NOT_FOUND, pages: [] };
  }
  const context = excerpts.map((e) => `[صفحة ${e.page_number}]\n${e.text}`).join('\n\n');
  const system = [
    'انت مساعد بيجاوب من نص محاضرة الطالب بس.',
    'قواعد:',
    '1) الإجابة لازم تكون من النص اللي اتوصلك. ممنوع معلومات عامة.',
    '2) لو الإجابة مش في النص، اكتب بالحرف: «مش موجودة في المحاضرة».',
    '3) حط رقم الصفحة اللي جبت منها الإجابة بالشكل: [صفحة N].',
  ].join('\n');
  const result = await runChain({
    purpose: 'chat',
    request: {
      system,
      text: `سؤال الطالب: ${question}\n\nنص المحاضرة:\n${context}`,
      json: false,
      maxOutputTokens: 700,
      temperature: 0.2,
    },
    interactive: true,
    ownerId,
    sourceId,
    keys,
  });
  if (!result.ok) return { ok: false, reason: result.reason || 'model-failed', resumeAt: result.resumeAt || null };
  const text = String(result.text || '').trim();
  if (!text) return { ok: false, reason: 'empty-answer' };
  const pages = [...text.matchAll(/\[?صفحة\s*(\d+)\]?/g)].map((m) => Number(m[1]));
  const found = !text.includes(NOT_FOUND);
  return { ok: true, found, text, pages: [...new Set(pages)] };
}

export async function askAssistant({ question, ownerId, keys }) {
  const result = await runChain({
    purpose: 'chat',
    request: {
      system: 'انت مساعد مذاكرة. ساعد الطالب في تنظيم مذاكرته وشرح المفاهيم ببساطة. ردك قصير ومباشر بالمصري.',
      text: String(question || ''),
      json: false,
      maxOutputTokens: 700,
      temperature: 0.3,
    },
    interactive: true,
    ownerId,
    keys,
  });
  if (!result.ok) return { ok: false, reason: result.reason || 'model-failed' };
  const text = String(result.text || '').trim();
  if (!text) return { ok: false, reason: 'empty-answer' };
  return { ok: true, text };
}

export async function saveMessage({ sessionId, role, text, pages = [], found = null, model = null, citations = null }) {
  const refs = citations && citations.length ? citations : pages.map((p) => ({ page: p }));
  const rows = await query(
    `insert into chat_messages (session_id, role, text, pages, found, model, citations)
     values ($1::uuid, $2, $3, $4::int[], $5, $6, $7::jsonb) returning id`,
    [sessionId, role, text, pages, found, model, JSON.stringify(refs)]
  );
  return rows[0];
}

export async function listChatSources({ userId, teamId }) {
  return query(
    `select s.id, s.title, s.page_count, s.subject_id, sub.name as subject_name
       from sources s left join subjects sub on sub.id = s.subject_id
      where s.team_id = $1::uuid and (s.scope = 'team' or s.owner_id = $2::uuid)
      order by s.created_at desc limit 50`,
    [teamId, userId]
  );
}
