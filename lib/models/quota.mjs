// عدّ الحصص: المصدر الوحيد للحقيقة صف في القاعدة، والزيادة بتحصل قبل الاستدعاء
// بـon conflict واحدة (ذرّية)، والقراءة بتتكاش 5 ثواني في الـinstance بس.
import { systemQuery } from '../db.mjs';
import { capFor, modelById } from './catalog.mjs';

const CACHE_MS = 5000;
const cache = new Map();

export function clearCache() {
  cache.clear();
}

function keyOf(provider, modelId, dayKey) {
  return provider + '|' + modelId + '|' + dayKey;
}

// صف واحد لكل وظيفة، وبنلخصهم في صف واحد للموديل عشان نعرف «خلص ولا لأ».
export async function readUsage({ provider, modelId, dayKey, fresh = false }) {
  const key = keyOf(provider, modelId, dayKey);
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.row;
  const rows = await systemQuery(
    `select
       coalesce(sum(requests_used),0)::int as total,
       coalesce(sum(tokens_in),0)::bigint as tokens_in,
       coalesce(sum(tokens_out),0)::bigint as tokens_out,
       max(spent_at) as spent_at,
       max(cooldown_until) as cooldown_until,
       max(reset_at) as reset_at,
       bool_or(reset_estimated) as reset_estimated
     from model_usage where provider = $1 and model_id = $2 and day_key = $3`,
    [provider, modelId, dayKey],
  );
  const row = rows[0] || { total: 0, tokens_in: 0, tokens_out: 0 };
  const out = {
    total: Number(row.total) || 0,
    tokensIn: Number(row.tokens_in) || 0,
    tokensOut: Number(row.tokens_out) || 0,
    spentAt: row.spent_at || null,
    cooldownUntil: row.cooldown_until || null,
    resetAt: row.reset_at || null,
    resetEstimated: !!row.reset_estimated,
  };
  cache.set(key, { at: Date.now(), row: out });
  return out;
}

// الزيادة الذرّية: لو الوظيفة وصلت سقفها، مفيش صف بيرجع وبنعتبر الموديل مقفول
// للوظيفة دي. السقوف مجموعها 100% من الحصة، فمجموع الوظائف ما بيعديش الحصة.
export async function reserve({ provider, modelId, purpose, dayKey }) {
  const model = modelById(modelId);
  if (!model) return { allowed: false, reason: 'unknown-model' };
  const cap = capFor(model, purpose);
  const rows = await systemQuery(
    `insert into model_usage (provider, model_id, day_key, purpose, requests_used)
     values ($1,$2,$3,$4,1)
     on conflict (provider, model_id, day_key, purpose) do update
       set requests_used = model_usage.requests_used + 1, updated_at = now()
       where model_usage.requests_used < $5
     returning requests_used`,
    [provider, modelId, dayKey, purpose, cap],
  );
  cache.delete(keyOf(provider, modelId, dayKey));
  if (!rows.length) return { allowed: false, reason: 'cap', cap };
  return { allowed: true, used: rows[0].requests_used, cap };
}

export async function addTokens({ provider, modelId, purpose, dayKey, tokensIn = 0, tokensOut = 0 }) {
  if (!tokensIn && !tokensOut) return;
  await systemQuery(
    `update model_usage set tokens_in = tokens_in + $5, tokens_out = tokens_out + $6, updated_at = now()
     where provider = $1 and model_id = $2 and day_key = $3 and purpose = $4`,
    [provider, modelId, dayKey, purpose, tokensIn, tokensOut],
  );
  cache.delete(keyOf(provider, modelId, dayKey));
}

// الموديل خلص لحد التجديد: بيتعلم خلص، وبيرجع أول لما المزود يقول أو لما نجرب
// استدعاء حقيقي ينجح. مفيش فك حجز بالتخمين.
export async function markSpent({ provider, modelId, dayKey, purpose, resetAt = null, estimated = false }) {
  await systemQuery(
    `update model_usage set spent_at = now(), reset_at = coalesce($5, reset_at),
       reset_estimated = $6, updated_at = now()
     where provider = $1 and model_id = $2 and day_key = $3 and purpose = $4`,
    [provider, modelId, dayKey, purpose, resetAt, estimated],
  );
  cache.delete(keyOf(provider, modelId, dayKey));
}

// 429 بالدقيقة: الموديل بيتخطى لحد الوقت اللي المزود قاله بس.
export async function setCooldown({ provider, modelId, dayKey, purpose, until }) {
  await systemQuery(
    `update model_usage set cooldown_until = $5, updated_at = now()
     where provider = $1 and model_id = $2 and day_key = $3 and purpose = $4`,
    [provider, modelId, dayKey, purpose, until],
  );
  cache.delete(keyOf(provider, modelId, dayKey));
}

// ملخص لكل موديل في يوم معين: اللي الواجهة بتقوله من غير ما تسمّي مزود.
export async function daySnapshot(dayKeys) {
  const rows = await systemQuery(
    `select provider, model_id, purpose, day_key, requests_used, tokens_in, tokens_out, spent_at, cooldown_until
     from model_usage where day_key = any($1::date[]) order by model_id, purpose`,
    [dayKeys],
  );
  return rows;
}
