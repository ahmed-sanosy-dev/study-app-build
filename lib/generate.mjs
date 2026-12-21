// توليد مادة المذاكرة لمحاضرة: كويز 20 سؤال + ملخص + شرح، كلهم مربوطين بأرقام الصفحات.
// القاعدة: نفس المحاضرة بنفس المستوى بترجع المخزن، والتوليد بيحصل مرة واحدة بس.
import { query } from './db.mjs';
import { runChain } from './models/chain.mjs';
import { QUIZ_SIZE, buildGenerationPrompt, normalizeLevel, parseGeneration } from './models/prompt.mjs';

// المستويات اللي ليها كويز مخزن للمحاضرة، الأحدث الأول.
// اللوحة بتفتح على أول واحد عشان المستخدم مايشوفش «لسه» وهو عنده كويز متخزن.
export async function listStoredLevels({ sourceId }) {
  const rows = await query(
    `select coalesce(level,'standard') as level, max(created_at) as at
     from artifacts
     where source_id = $1 and kind = 'quiz' and status = 'done'
     group by 1
     order by at desc`,
    [sourceId],
  );
  return rows.map((row) => ({ level: row.level, at: row.at }));
}

// المخرج الجاهز لمحاضرة ومستوى: بنقراه كامل (كويز + ملخص + شرح) في استعلام واحد.
export async function readStored({ sourceId, level }) {
  const normLevel = normalizeLevel(level);
  const artifacts = await query(
    `select id, kind, payload, model, tokens, page_count, created_at
     from artifacts
     where source_id = $1 and coalesce(level,'') = $2 and status = 'done'
     order by created_at desc`,
    [sourceId, normLevel],
  );
  const quiz = artifacts.find((row) => row.kind === 'quiz');
  if (!quiz) return null;
  const questions = await query(
    `select id, position, page_number, type, prompt, choices, answer, explanation, concept
     from quiz_questions where artifact_id = $1 order by position nulls last, id`,
    [quiz.id],
  );
  const summary = artifacts.find((row) => row.kind === 'summary');
  const explain = artifacts.find((row) => row.kind === 'explain');
  return {
    artifactId: quiz.id,
    level: normLevel,
    model: quiz.model,
    tokens: quiz.tokens,
    pageCount: quiz.page_count,
    createdAt: quiz.created_at,
    summary: summary?.payload?.text || '',
    explanation: explain?.payload?.text || '',
    questions,
  };
}

export async function touchReuse({ sourceId, level }) {
  await query(
    `update artifacts set reused_count = reused_count + 1
     where source_id = $1 and coalesce(level,'') = $2 and status = 'done' and kind = 'quiz'`,
    [sourceId, normalizeLevel(level)],
  );
}

async function storeArtifact({ sourceId, teamId, ownerId, scope, kind, level, model, tokens, payload, pageCount }) {
  const rows = await query(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, model, tokens, payload, page_count)
     values ($1,$2,$3,$4,$5,'ar',$6,'done',$7,$8,$9,$10)
     on conflict do nothing
     returning id`,
    [sourceId, teamId, ownerId, scope, kind, normalizeLevel(level), model, tokens, JSON.stringify(payload), pageCount],
  );
  if (rows.length) return rows[0].id;
  const existing = await query(
    `select id from artifacts where source_id = $1 and kind = $2 and coalesce(level,'') = $3 and status = 'done' limit 1`,
    [sourceId, kind, normalizeLevel(level)],
  );
  return existing[0]?.id || null;
}

async function storeQuestions({ artifactId, questions, model }) {
  if (!artifactId || !questions.length) return;
  const existing = await query('select count(*)::int as n from quiz_questions where artifact_id = $1', [artifactId]);
  if (Number(existing[0]?.n) > 0) return;
  for (let index = 0; index < questions.length; index++) {
    const q = questions[index];
    await query(
      `insert into quiz_questions (artifact_id, page_number, type, prompt, choices, answer, explanation, concept, position, model)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       on conflict do nothing`,
      [
        artifactId,
        q.pageNumber,
        q.type,
        q.prompt,
        q.choices ? JSON.stringify(q.choices) : null,
        q.answer,
        q.explanation || null,
        q.concept || null,
        index + 1,
        model,
      ],
    );
  }
}

// التوليد نفسه. interactive=true معناها المستخدم واقف مستني (سقف 20 ثانية و3 موديلات).
export async function generateForSource({ sourceId, level = 'standard', ownerId, teamId, scope = 'team', keys, interactive = true, force = false }) {
  const normLevel = normalizeLevel(level);
  if (!force) {
    const stored = await readStored({ sourceId, level: normLevel });
    if (stored) {
      await touchReuse({ sourceId, level: normLevel });
      return { ok: true, reused: true, ...stored };
    }
  }

  const sourceRows = await query(
    `select id, team_id, owner_id, scope, title, page_count from sources where id = $1`,
    [sourceId],
  );
  const source = sourceRows[0];
  if (!source) return { ok: false, code: 'missing-source' };
  const pageRows = await query(
    'select number, text from pages where source_id = $1 order by number',
    [sourceId],
  );
  const pages = pageRows.filter((row) => String(row.text || '').trim().length >= 10);
  if (!pages.length) return { ok: false, code: 'no-text' };

  const prompt = buildGenerationPrompt({ pages, level: normLevel, title: source.title });
  const started = Date.now();
  const result = await runChain({
    purpose: 'gen',
    request: prompt.request,
    tokensEstimate: prompt.tokensEstimate,
    interactive,
    ownerId: ownerId || source.owner_id,
    sourceId,
    keys,
  });

  if (!result.ok) {
    return {
      ok: false,
      paused: !!result.exhausted,
      reason: result.reason,
      resumeAt: result.resumeAt || null,
      movedToBackground: !!result.movedToBackground,
      attempts: result.attempts,
      ms: Date.now() - started,
    };
  }

  const parsed = parseGeneration(result.text, { pageNumbers: prompt.pageNumbers, title: source.title });
  if (!parsed.ok) {
    return { ok: false, reason: 'unparsable', attempts: result.attempts, ms: Date.now() - started };
  }
  if (!parsed.questions.length) {
    return { ok: false, reason: 'no-questions', dropped: parsed.dropped, attempts: result.attempts, ms: Date.now() - started };
  }

  // لو الفلترة شالت أسئلة (صفحة مش في المحاضرة، أو إجابة «مش موجود في المحاضرة»)،
  // بنطلب الناقص مرة واحدة بس بنفس المحاضرة. مش بنخترع ومش بنعيد اللي اتشال.
  let questions = parsed.questions;
  let topUp = null;
  if (questions.length < QUIZ_SIZE) {
    const missing = QUIZ_SIZE - questions.length;
    const topPrompt = buildGenerationPrompt({
      pages,
      level: normLevel,
      title: source.title,
      missing,
      existingPrompts: questions.map((question) => question.prompt),
    });
    const topResult = await runChain({
      purpose: 'gen',
      request: topPrompt.request,
      tokensEstimate: topPrompt.tokensEstimate,
      interactive,
      ownerId: ownerId || source.owner_id,
      sourceId,
      keys,
    });
    topUp = { missing, ok: !!topResult.ok, reason: topResult.ok ? 'ok' : topResult.reason || null };
    if (topResult.ok) {
      const extra = parseGeneration(topResult.text, { pageNumbers: prompt.pageNumbers, title: source.title });
      if (extra.ok) {
        const seen = new Set(questions.map((question) => question.prompt.trim()));
        for (const question of extra.questions) {
          if (questions.length >= QUIZ_SIZE) break;
          const key = question.prompt.trim();
          if (seen.has(key)) continue;
          seen.add(key);
          questions.push(question);
        }
      }
    }
  }

  const common = {
    sourceId,
    teamId: teamId || source.team_id,
    ownerId: ownerId || source.owner_id,
    scope: source.scope || scope,
    level: normLevel,
    pageCount: source.page_count || pages.length,
  };
  const quizId = await storeArtifact({
    ...common,
    kind: 'quiz',
    model: result.model,
    tokens: (result.tokensIn || 0) + (result.tokensOut || 0),
    payload: { questionCount: questions.length, dropped: parsed.dropped.length, topUp },
  });
  await storeQuestions({ artifactId: quizId, questions, model: result.model });
  if (parsed.summary) {
    await storeArtifact({ ...common, kind: 'summary', model: result.model, tokens: 0, payload: { text: parsed.summary } });
  }
  if (parsed.explanation) {
    await storeArtifact({ ...common, kind: 'explain', model: result.model, tokens: 0, payload: { text: parsed.explanation } });
  }

  // الأسئلة اللي بترجع للعميل لازم تكون هي نفسها اللي اتخزنت، بأرقامها (ids).
  // لو رجّعنا أسئلة الموديل من غير ids، العميل بيمسك إجاباته على p1..pN والسيرفر بيدوّر
  // على uuids فمش بيلاقي حاجة ويكتب إجابات فاضية.
  const saved = await readStored({ sourceId, level: normLevel });
  if (!saved?.questions?.length) {
    return { ok: false, reason: 'store-readback-failed', attempts: result.attempts, ms: Date.now() - started };
  }

  return {
    ok: true,
    reused: false,
    artifactId: saved.artifactId || quizId,
    level: normLevel,
    model: result.model,
    tokens: (result.tokensIn || 0) + (result.tokensOut || 0),
    summary: parsed.summary,
    explanation: parsed.explanation,
    questions: saved.questions,
    topUp,
    dropped: parsed.dropped,
    attempts: result.attempts,
    truncated: prompt.truncated,
    ms: Date.now() - started,
  };
}

// ---------- الشغل في الخلفية ----------
// الطلب التفاعلي ليه سقف 20 ثانية؛ اللي بيعدّيه بيتحول لصف في الطابور ويرجع للخلفية
// (زي ما المستند بيقول §5)، والعميل بينادي مسار الشغل لحد ما يخلص.
export async function queueGeneration({ sourceId, level = 'standard', ownerId = null }) {
  const rows = await query(
    `select id, team_id, owner_id, scope from sources where id = $1`,
    [sourceId],
  );
  const source = rows[0];
  if (!source) return null;
  const inserted = await query(
    `insert into artifacts (source_id, team_id, owner_id, scope, kind, lang, level, status, payload)
     values ($1,$2,$3,$4,'quiz','ar',$5,'queued',$6)
     returning id`,
    [sourceId, source.team_id, ownerId || source.owner_id, source.scope, normalizeLevel(level), JSON.stringify({ queued: true })],
  );
  return inserted[0] || null;
}

export async function queuedJob({ sourceId = null } = {}) {
  const rows = await query(
    `select id, source_id, level, owner_id from artifacts
     where status = 'queued' and kind = 'quiz' and ($1::uuid is null or source_id = $1)
     order by created_at limit 1`,
    [sourceId],
  );
  return rows[0] || null;
}

export async function runQueuedJob({ sourceId = null, keys } = {}) {
  const job = await queuedJob({ sourceId });
  if (!job) return { ok: true, done: true, empty: true };
  await query("update artifacts set status = 'running' where id = $1", [job.id]);
  const out = await generateForSource({
    sourceId: job.source_id,
    level: job.level,
    ownerId: job.owner_id,
    keys,
    interactive: false,
    force: true,
  });
  if (out.ok) {
    await query('delete from artifacts where id = $1', [job.id]);
    return { ok: true, done: true, artifactId: out.artifactId, questions: out.questions?.length || 0 };
  }
  // الحصة خلصت أو حصلت غلطة: الصف بيرجع في الطابور وبيتعلم عليه، مش بيتشال.
  await query(
    "update artifacts set status = 'queued', payload = $2 where id = $1",
    [job.id, JSON.stringify({ queued: true, paused: !!out.paused, reason: out.reason || null, resumeAt: out.resumeAt || null })],
  );
  return { ok: false, done: false, paused: !!out.paused, reason: out.reason || null, resumeAt: out.resumeAt || null };
}
