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
    `select id, role, text, pages, found, created_at from chat_messages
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

export async function saveMessage({ sessionId, role, text, pages = [], found = null, model = null }) {
  const rows = await query(
    `insert into chat_messages (session_id, role, text, pages, found, model, citations)
     values ($1::uuid, $2, $3, $4::int[], $5, $6, $7::jsonb) returning id`,
    [sessionId, role, text, pages, found, model, JSON.stringify(pages.map((p) => ({ page: p })))]
  );
  return rows[0];
}

export async function listChatSources({ userId, teamId }) {
  return query(
    `select id, title, page_count from sources
      where team_id = $1::uuid and (scope = 'team' or owner_id = $2::uuid)
      order by created_at desc limit 50`,
    [teamId, userId]
  );
}
