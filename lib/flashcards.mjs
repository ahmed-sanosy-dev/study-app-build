// الفلاش كاردز: توليد مرة واحدة وتخزين، والجلسة بتقرا المخزن على طول.
import { query } from './db.mjs';
import { runChain } from './models/chain.mjs';
import { buildFlashcardsPrompt, parseFlashcards, normalizeLevel } from './models/prompt.mjs';

// الكروت المخزنة لمحاضرة: بنقرا آخر artifact ناجح من نوع flashcards.
export async function readCards({ sourceId }) {
  const artifacts = await query(
    `select id, model, tokens, created_at from artifacts
      where source_id = $1 and kind = 'flashcards' and status = 'done'
      order by created_at desc limit 1`,
    [sourceId],
  );
  const artifact = artifacts[0];
  if (!artifact) return { cards: [], artifactId: null };
  const rows = await query(
    'select id, front, back, concept, page_number from flashcards where artifact_id = $1 order by id',
    [artifact.id],
  );
  return {
    artifactId: artifact.id,
    createdAt: artifact.created_at,
    cards: rows.map((row) => ({
      id: row.id,
      front: row.front,
      back: row.back,
      concept: row.concept || 'عام',
      pageNumber: row.page_number,
    })),
  };
}

export async function generateCards({ sourceId, ownerId, keys, level = 'standard' }) {
  const stored = await readCards({ sourceId });
  if (stored.cards.length) return { ok: true, reused: true, ...stored };

  const sourceRows = await query('select id, owner_id, team_id, scope, title from sources where id = $1', [sourceId]);
  const source = sourceRows[0];
  if (!source) return { ok: false, code: 'missing-source' };

  const pageRows = await query('select number, text from pages where source_id = $1 order by number', [sourceId]);
  const pages = pageRows.filter((row) => String(row.text || '').trim().length >= 10);
  if (!pages.length) return { ok: false, code: 'no-text' };

  const prompt = buildFlashcardsPrompt({ pages, level: normalizeLevel(level), title: source.title });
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

  const parsed = parseFlashcards(result.text, { pageNumbers: prompt.pageNumbers, title: source.title });
  if (!parsed.ok) return { ok: false, code: 'unparsable' };
  if (!parsed.cards.length) return { ok: false, code: 'no-cards', dropped: parsed.dropped };

  const artifactRows = await query(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, model, tokens, payload, page_count)
     values ($1,$2,$3,$4,'flashcards','ar',$5,'done',$6,$7,$8,$9)
     on conflict do nothing
     returning id`,
    [
      sourceId,
      source.team_id,
      ownerId || source.owner_id,
      source.scope || 'team',
      normalizeLevel(level),
      result.model || null,
      result.tokensOut || null,
      JSON.stringify({ count: parsed.cards.length }),
      pages.length,
    ],
  );
  const artifactId = artifactRows[0]?.id;
  if (!artifactId) return { ok: false, code: 'store-failed' };

  for (const card of parsed.cards) {
    await query(
      'insert into flashcards (artifact_id, page_number, front, back, concept) values ($1,$2,$3,$4,$5)',
      [artifactId, card.pageNumber, card.front, card.back, card.concept],
    );
  }

  const saved = await readCards({ sourceId });
  return { ok: true, reused: false, dropped: parsed.dropped, ...saved };
}
