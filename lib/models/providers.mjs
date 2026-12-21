// المشترك بين المزودين: كل واحد بيرجع شكل واحد، عشان السلسلة متبقاش عارفة مين اللي رد.
// الأخطاء بتتصنّف هنا (429 / عطل مؤقت / غلطة عندنا / مفتاح / محتوى) والسلسلة بتقرر.

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

function classifyStatus(status) {
  if (status === 429) return 'rate';
  if (status === 401 || status === 403) return 'auth';
  if (status === 400 || status === 404) return 'request';
  if (status === 413) return 'too-large';
  if (status >= 500) return 'transient';
  return 'unknown';
}

function parseRetryAfter(value) {
  if (!value) return null;
  const asNumber = Number(value);
  if (Number.isFinite(asNumber)) return Math.max(0, asNumber * 1000);
  const asDate = Date.parse(value);
  if (Number.isFinite(asDate)) return Math.max(0, asDate - Date.now());
  return null;
}

function imagePart(image) {
  return { inline_data: { mime_type: image.mime, data: image.data } };
}

// أي رسالة خطأ بتخرج من هنا لازم تتشال منها المفاتيح، حتى لو المزوّد كتبها في نصه.
function redact(message, apiKey) {
  const text = String(message ?? '');
  if (!apiKey) return text;
  const key = String(apiKey);
  return text.split(key).join('***');
}

export async function callGemini({ model, apiKey, request, signal }) {
  const parts = [];
  if (request.text) parts.push({ text: request.text });
  for (const image of request.images || []) parts.push(imagePart(image));
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: request.temperature ?? 0.2,
      maxOutputTokens: request.maxOutputTokens || 4096,
      ...(request.json ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (request.system) body.systemInstruction = { parts: [{ text: request.system }] };
  let res;
  try {
    res = await fetch(`${GEMINI_BASE}/models/${model.id}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    return { ok: false, code: 'transient', message: redact(err?.message || err, apiKey) };
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message = data?.error?.message || 'HTTP ' + res.status;
    return {
      ok: false,
      status: res.status,
      code: classifyStatus(res.status),
      message: redact(message, apiKey).slice(0, 300),
      retryAfterMs: parseRetryAfter(res.headers.get('retry-after')),
    };
  }
  const candidate = data?.candidates?.[0];
  const finish = candidate?.finishReason || '';
  const text = (candidate?.content?.parts || []).map((p) => p.text || '').join('').trim();
  const usage = data?.usageMetadata || {};
  return {
    ok: true,
    text,
    finish,
    blocked: /SAFETY|RECITATION|BLOCKLIST|PROHIBITED/i.test(finish),
    empty: !text,
    tokensIn: Number(usage.promptTokenCount || 0),
    tokensOut: Number(usage.candidatesTokenCount || 0),
  };
}

export async function callGroq({ model, apiKey, request, signal }) {
  const content = [];
  if (request.text) content.push({ type: 'text', text: request.text });
  for (const image of request.images || []) {
    content.push({ type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.data}` } });
  }
  const messages = [];
  if (request.system) messages.push({ role: 'system', content: request.system });
  messages.push({ role: 'user', content: content.length === 1 && content[0].type === 'text' ? content[0].text : content });
  const body = {
    model: model.id,
    messages,
    // موديلات gpt-oss بتحسب توكنز التفكير من نفس السقف: أي سقف أقل من 64 بيرجع
    // 200 بجسم فاضي، والطلب بيتحسب من الحصة. الحد الأدنى هنا 64.
    max_tokens: Math.max(model.minOutputTokens || 64, request.maxOutputTokens || 4096),
    temperature: request.temperature ?? 0.2,
    ...(request.json ? { response_format: { type: 'json_object' } } : {}),
  };
  let res;
  try {
    res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    return { ok: false, code: 'transient', message: redact(err?.message || err, apiKey) };
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: classifyStatus(res.status),
      message: redact(data?.error?.message || 'HTTP ' + res.status, apiKey).slice(0, 300),
      retryAfterMs: parseRetryAfter(res.headers.get('retry-after')),
      resetRequests: res.headers.get('x-ratelimit-reset-requests') || null,
      remainingRequests: res.headers.get('x-ratelimit-remaining-requests') || null,
    };
  }
  const choice = data?.choices?.[0];
  const text = String(choice?.message?.content || '').trim();
  const usage = data?.usage || {};
  return {
    ok: true,
    text,
    finish: choice?.finish_reason || '',
    blocked: false,
    empty: !text,
    tokensIn: Number(usage.prompt_tokens || 0),
    tokensOut: Number(usage.completion_tokens || 0),
    resetRequests: res.headers.get('x-ratelimit-reset-requests') || null,
  };
}

// مقعد اختبار: البوابة بتحط مزود وهمي عشان تختبر السلسلة والعد من غير ما تصرف حصة
// حقيقية. مفيش أي تأثير على التشغيل العادي لأنه بيبقى null.
let override = null;

export function setProviderOverride(fn) {
  override = fn;
}

export function clearProviderOverride() {
  override = null;
}

export function callProvider({ model, apiKey, request, signal }) {
  if (override) return override({ model, apiKey, request });
  if (model.provider === 'gemini') return callGemini({ model, apiKey, request, signal });
  if (model.provider === 'groq') return callGroq({ model, apiKey, request, signal });
  return Promise.resolve({ ok: false, code: 'request', message: 'مزود مش معروف: ' + model.provider });
}
