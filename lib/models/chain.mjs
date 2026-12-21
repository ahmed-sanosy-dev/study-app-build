// سلسلة النماذج: بتاخد طلب واحد، وبتلف على الموديلات بالترتيب، وبتتعامل مع كل نوع
// خطأ زي ما المستند بيقول (§5)، وبتسجل كل انتقال (§6.2)، وبتوقف قبل ما تعدي الحصة.
import { systemQuery } from '../db.mjs';
import {
  GROQ_SKIP_TOKENS,
  INTERACTIVE_DEADLINE_MS,
  INTERACTIVE_MAX_MODELS,
  MAX_ATTEMPTS_PER_MODEL,
  RATE_RETRY_AFTER_MS,
  chainFor,
  dayKeyFor,
  nextResetFor,
} from './catalog.mjs';
import { addTokens, markSpent, readUsage, reserve, setCooldown } from './quota.mjs';
import { callProvider } from './providers.mjs';

export function keysFromEnv(env = process.env) {
  return { gemini: env.GEMINI_API_KEY || '', groq: env.GROQ_API_KEY || '' };
}

// مفتاح المستخدم بييجي في هيدر الطلب، وبيستخدم للنداء ده وبس:
// مابيتخزنش ولا بيتطبع ولا بيتكتب في أي لوج. الـenv بديل لو الطلب مفيهوش مفتاح.
export function keysFromRequest(request, env = process.env) {
  const fallback = keysFromEnv(env);
  let key = '';
  let provider = '';
  try {
    key = String(request?.headers?.get('x-model-key') || '').trim();
    provider = String(request?.headers?.get('x-model-provider') || '').trim().toLowerCase();
  } catch {
    key = '';
  }
  if (!key) return fallback;
  if (provider === 'groq') return { gemini: fallback.gemini, groq: key };
  if (provider === 'gemini') return { gemini: key, groq: fallback.groq };
  if (key.startsWith('gsk_')) return { gemini: fallback.gemini, groq: key };
  return { gemini: key, groq: fallback.groq };
}

async function logEvent({ ownerId, sourceId, purpose, modelId, nextModel, reason, status, tokensIn = 0, tokensOut = 0 }) {
  try {
    await systemQuery(
      `insert into model_events (owner_id, source_id, purpose, model_id, next_model, reason, status, tokens_in, tokens_out)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [ownerId, sourceId, purpose, modelId, nextModel, reason, status, tokensIn, tokensOut],
    );
  } catch {
    // السجل مايوقفش الشغل: لو القاعدة مش قادرة تكتب، الطلب بيكمل.
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// سقف زمن للطلب الواحد. التفاعلي 20 ثانية (وبعده بيتحول للخلفية)، والخلفي أطول.
function timeoutFor(interactive, deadlineAt) {
  if (!interactive) return 120000;
  return Math.max(1000, deadlineAt - Date.now());
}

export async function runChain({
  purpose = 'gen',
  request,
  tokensEstimate = 0,
  interactive = true,
  ownerId = null,
  sourceId = null,
  keys = keysFromEnv(),
  deadlineMs = INTERACTIVE_DEADLINE_MS,
}) {
  const chain = chainFor(purpose);
  const deadlineAt = Date.now() + deadlineMs;
  const attempts = [];
  const startedAt = Date.now();
  let modelsTried = 0;
  let lastReason = null;

  for (let index = 0; index < chain.length; index++) {
    const model = chain[index];
    const nextModel = chain[index + 1]?.id || null;

    if (interactive && modelsTried >= INTERACTIVE_MAX_MODELS) {
      lastReason = 'interactive-limit';
      await logEvent({ ownerId, sourceId, purpose, modelId: model.id, reason: 'interactive-limit', status: 'stop' });
      break;
    }
    if (interactive && Date.now() - startedAt >= deadlineMs) {
      return {
        ok: false,
        movedToBackground: true,
        attempts,
        reason: 'deadline',
        resumeAt: null,
      };
    }
    // §4.5: أي طلب فوق 6 آلاف توكن بيتخطى Groq خالص (8 آلاف في الدقيقة).
    if (model.provider === 'groq' && tokensEstimate > GROQ_SKIP_TOKENS) {
      attempts.push({ model: model.id, reason: 'too-big-for-groq' });
      await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'too-big-for-groq', status: 'skip' });
      continue;
    }
    const apiKey = keys[model.provider];
    if (!apiKey) {
      attempts.push({ model: model.id, reason: 'no-key' });
      await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'no-key', status: 'skip' });
      continue;
    }
    if (!model.vision && (request.images || []).length) {
      attempts.push({ model: model.id, reason: 'no-vision' });
      continue;
    }

    const dayKey = dayKeyFor(model.provider);
    const usage = await readUsage({ provider: model.provider, modelId: model.id, dayKey, fresh: true });
    if (usage.spentAt) {
      attempts.push({ model: model.id, reason: 'spent-today' });
      await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'spent-today', status: 'skip' });
      continue;
    }
    if (usage.cooldownUntil && new Date(usage.cooldownUntil).getTime() > Date.now()) {
      attempts.push({ model: model.id, reason: 'cooldown' });
      await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'cooldown', status: 'skip' });
      continue;
    }

    const slot = await reserve({ provider: model.provider, modelId: model.id, purpose, dayKey });
    if (!slot.allowed) {
      attempts.push({ model: model.id, reason: 'cap', cap: slot.cap });
      await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'cap', status: 'skip' });
      continue;
    }

    modelsTried++;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutFor(interactive, deadlineAt));
      const out = await callProvider({ model, apiKey, request, signal: controller.signal }).finally(() => clearTimeout(timer));

      if (out.ok && out.text) {
        await addTokens({ provider: model.provider, modelId: model.id, purpose, dayKey, tokensIn: out.tokensIn, tokensOut: out.tokensOut });
        attempts.push({ model: model.id, status: 'ok', tokensIn: out.tokensIn, tokensOut: out.tokensOut });
        await logEvent({ ownerId, sourceId, purpose, modelId: model.id, reason: 'ok', status: 'ok', tokensIn: out.tokensIn, tokensOut: out.tokensOut });
        return { ok: true, model: model.id, provider: model.provider, text: out.text, tokensIn: out.tokensIn, tokensOut: out.tokensOut, attempts };
      }

      if (out.ok && out.empty) {
        // رد فاضي مش نجاح: بيتعامل كفشل وبيتنقل للموديل اللي بعده.
        attempts.push({ model: model.id, status: 'empty' });
        await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'empty', status: 'fail' });
        lastReason = 'empty';
        break;
      }

      if (out.blocked) {
        // قرار محتوى: في القراءة بنجرب موديل تاني مرة واحدة، وفي التوليد بنوقف.
        attempts.push({ model: model.id, status: 'blocked' });
        await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'content', status: 'fail' });
        lastReason = 'content';
        if (purpose === 'gen') {
          return { ok: false, reason: 'content', blocked: true, attempts };
        }
        break;
      }

      if (out.code === 'rate') {
        const retryAfter = out.retryAfterMs;
        if (retryAfter !== null && retryAfter < RATE_RETRY_AFTER_MS && attempt < MAX_ATTEMPTS_PER_MODEL) {
          attempts.push({ model: model.id, status: 'rate-per-minute', waitMs: retryAfter });
          await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'rate-minute', status: 'retry' });
          await sleep(retryAfter);
          continue;
        }
        const resetAt = model.provider === 'gemini' ? nextResetFor('gemini') : null;
        await markSpent({ provider: model.provider, modelId: model.id, dayKey, purpose, resetAt, estimated: !resetAt });
        attempts.push({ model: model.id, status: 'rate-day' });
        await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'rate-day', status: 'fail' });
        lastReason = 'rate-day';
        break;
      }

      if (out.code === 'transient') {
        if (attempt < MAX_ATTEMPTS_PER_MODEL) {
          attempts.push({ model: model.id, status: 'transient' });
          await logEvent({ ownerId, sourceId, purpose, modelId: model.id, nextModel, reason: 'transient', status: 'retry' });
          await sleep(1000);
          continue;
        }
        attempts.push({ model: model.id, status: 'transient-give-up' });
        lastReason = 'transient';
        break;
      }

      if (out.code === 'auth') {
        // مفتاح غلط: مش بيتحل بالتبديل.
        await logEvent({ ownerId, sourceId, purpose, modelId: model.id, reason: 'auth', status: 'stop' });
        return { ok: false, reason: 'auth', attempts };
      }

      if (out.code === 'too-large') {
        await logEvent({ ownerId, sourceId, purpose, modelId: model.id, reason: 'too-large', status: 'stop' });
        return { ok: false, reason: 'too-large', attempts };
      }

      // 400/404 أو أي حاجة تانية: غلطة عندنا، مفيش تبديل.
      await logEvent({ ownerId, sourceId, purpose, modelId: model.id, reason: 'request', status: 'stop', });
      return { ok: false, reason: 'request', message: out.message, attempts };
    }
  }

  // السلسلة خلصت: التطبيق بيكمل شغل، والتوليد بيقف لحد التجديد.
  const resumeAt = nextResetFor('gemini');
  return { ok: false, exhausted: true, reason: lastReason || 'exhausted', resumeAt, attempts };
}
