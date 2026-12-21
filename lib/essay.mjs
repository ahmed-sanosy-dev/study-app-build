// الأسئلة المقالية: توليد مرة واحدة وتخزين في artifacts.payload (مش جدول جديد،
// عشان مفيش migration مطلوبة على قاعدة الإنتاج). القراءة بتشتغل من غير مفتاح.
import { query } from './db.mjs';
import { runChain } from './models/chain.mjs';
import { buildEssayPrompt, parseEssay, normalizeLevel } from './models/prompt.mjs';

export async function readEssays({ sourceId }) {
  const rows = await query(
    `select id, payload, model, tokens, created_at from artifacts
      where source_id = $1 and kind = 'essay' and status = 'done'
      order by created_at desc limit 1`,
    [sourceId],
  );
  const artifact = rows[0];
  if (!artifact) return { questions: [], artifactId: null };
  const payload = artifact.payload && typeof artifact.payload === 'object' ? artifact.payload : {};
  const questions = Array.isArray(payload.questions) ? payload.questions : [];
  return {
    artifactId: artifact.id,
    createdAt: artifact.created_at,
    questions: questions.map((row, index) => ({
      id: String(row.id || artifact.id + '-' + index),
      question: String(row.question || ''),
      answer: String(row.answer || ''),
      concept: String(row.concept || 'عام'),
      pageNumber: Number(row.pageNumber || row.page_number || 0),
    })),
  };
}

export async function generateEssays({ sourceId, ownerId, keys, level = 'standard' }) {
  const stored = await readEssays({ sourceId });
  if (stored.questions.length) return { ok: true, reused: true, ...stored };

  const sourceRows = await query('select id, owner_id, team_id, scope, title from sources where id = $1', [sourceId]);
  const source = sourceRows[0];
  if (!source) return { ok: false, code: 'missing-source' };

  const pageRows = await query('select number, text from pages where source_id = $1 order by number', [sourceId]);
  const pages = pageRows.filter((row) => String(row.text || '').trim().length >= 10);
  if (!pages.length) return { ok: false, code: 'no-text' };

  const prompt = buildEssayPrompt({ pages, level: normalizeLevel(level), title: source.title });
  const result = await runChain({
    purpose: 'gen',
    request: prompt.request,
    tokensEstimate: prompt.tokensEstimate,
    interactive: true,
    ownerId: ownerId || source.owner_id,
    sourceId,
    keys,
  });
  if (!result.ok) return { ok: false, code: result.reason || 'model-failed', paused: !!result.exhausted };

  const parsed = parseEssay(result.text, { pageNumbers: prompt.pageNumbers, title: source.title });
  if (!parsed.ok) return { ok: false, code: 'unparsable' };
  if (!parsed.questions.length) return { ok: false, code: 'no-questions', dropped: parsed.dropped };

  const payload = { questions: parsed.questions, count: parsed.questions.length, level: normalizeLevel(level) };
  const saved = await query(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, model, tokens, payload, page_count)
     values ($1,$2,$3,$4,'essay','ar',$5,'done',$6,$7,$8,$9)
     returning id`,
    [
      sourceId,
      source.team_id,
      ownerId || source.owner_id,
      source.scope || 'team',
      normalizeLevel(level),
      result.model || null,
      result.tokens || 0,
      JSON.stringify(payload),
      pages.length,
    ],
  );
  return { ok: true, artifactId: saved[0]?.id || null, questions: parsed.questions, dropped: parsed.dropped };
}
