// الخريطة الذهنية: توليد مرة واحدة وتخزين في artifacts.payload، والقراءة بلا مفتاح.
import { query } from './db.mjs';
import { runChain } from './models/chain.mjs';
import { buildMindmapPrompt, parseMindmap, normalizeLevel } from './models/prompt.mjs';

export async function readMindmap({ sourceId }) {
  const rows = await query(
    `select id, payload, created_at from artifacts
      where source_id = $1 and kind = 'mindmap' and status = 'done'
      order by created_at desc limit 1`,
    [sourceId],
  );
  const artifact = rows[0];
  if (!artifact) return { root: '', branches: [], artifactId: null };
  const payload = artifact.payload && typeof artifact.payload === 'object' ? artifact.payload : {};
  const branches = Array.isArray(payload.branches) ? payload.branches : [];
  return {
    artifactId: artifact.id,
    createdAt: artifact.created_at,
    root: String(payload.root || ''),
    branches: branches.map((branch, index) => ({
      id: String(branch.id || artifact.id + '-b' + index),
      label: String(branch.label || ''),
      pageNumber: Number(branch.pageNumber || branch.page_number || 0),
      children: (Array.isArray(branch.children) ? branch.children : []).map((child, i) => ({
        id: String(child.id || artifact.id + '-b' + index + '-c' + i),
        label: String(child.label || ''),
        pageNumber: Number(child.pageNumber || child.page_number || 0),
      })),
    })),
  };
}

export async function generateMindmap({ sourceId, ownerId, keys, level = 'standard' }) {
  const stored = await readMindmap({ sourceId });
  if (stored.branches.length) return { ok: true, reused: true, ...stored };

  const sourceRows = await query('select id, owner_id, team_id, scope, title from sources where id = $1', [sourceId]);
  const source = sourceRows[0];
  if (!source) return { ok: false, code: 'missing-source' };

  const pageRows = await query('select number, text from pages where source_id = $1 order by number', [sourceId]);
  const pages = pageRows.filter((row) => String(row.text || '').trim().length >= 10);
  if (!pages.length) return { ok: false, code: 'no-text' };

  const prompt = buildMindmapPrompt({ pages, level: normalizeLevel(level), title: source.title });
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

  const parsed = parseMindmap(result.text, { pageNumbers: prompt.pageNumbers, title: source.title });
  if (!parsed.ok) return { ok: false, code: parsed.code || 'unparsable' };

  const payload = { root: parsed.root, branches: parsed.branches, level: normalizeLevel(level) };
  const saved = await query(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, model, tokens, payload, page_count)
     values ($1,$2,$3,$4,'mindmap','ar',$5,'done',$6,$7,$8,$9)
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
  return { ok: true, artifactId: saved[0]?.id || null, root: parsed.root, branches: parsed.branches, dropped: parsed.dropped };
}
