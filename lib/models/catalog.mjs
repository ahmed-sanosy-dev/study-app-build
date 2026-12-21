// كتالوج الموديلات المجانية والسلسلة، من مستند «النماذج والحصص والاحتياط» §1 و§2 و§4.
// الأرقام هنا هي الحدود اليومية والاحتياط، وأي تغيير في مزود بيتغير هنا وبس.
//
// ملاحظة اتأكدت من الـAPI الحقيقي يوم 8 ديسمبر 2026: الأسماء اللي في المستند مكتوبة
// بالشكل اللي في الكونسول، والاسم الحقيقي في النداء مختلف في حاجتين:
//   gemini-3-flash     → gemini-3-flash-preview
//   gemma-4-31b/26b    → gemma-4-31b-it / gemma-4-26b-a4b-it
// الباقي زي ما هو. الحصص نفسها من المستند.

export const PROVIDERS = { gemini: 'gemini', groq: 'groq' };

export const MODELS = [
  // Gemini: الحدود على المشروع، واليوم بتوقيت المحيط الهادي.
  { id: 'gemini-3.5-flash-lite', provider: 'gemini', rpm: 15, tpm: 250000, perDay: 500, vision: true },
  { id: 'gemini-3.1-flash-lite', provider: 'gemini', rpm: 15, tpm: 250000, perDay: 500, vision: true },
  { id: 'gemini-2.5-flash-lite', provider: 'gemini', rpm: 10, tpm: 250000, perDay: 20, vision: true },
  { id: 'gemini-3.8-flash', provider: 'gemini', rpm: 5, tpm: 250000, perDay: 20, vision: true },
  { id: 'gemini-3.6-flash', provider: 'gemini', rpm: 5, tpm: 250000, perDay: 20, vision: true },
  { id: 'gemini-3-flash-preview', provider: 'gemini', rpm: 5, tpm: 250000, perDay: 20, vision: true },
  { id: 'gemini-4-hydrogen', provider: 'gemini', rpm: 5, tpm: 250000, perDay: 20, vision: true },
  // Gemma: حصتها بالتوكن (14.4 ألف في اليوم) مش بالطلب، يعني حوالي 5 طلبات.
  { id: 'gemma-4-31b-it', provider: 'gemini', rpm: 30, tpm: 16000, perDay: 5, perDayTokens: 14400, vision: false },
  { id: 'gemma-4-26b-a4b-it', provider: 'gemini', rpm: 30, tpm: 16000, perDay: 5, perDayTokens: 14400, vision: false },
  // Groq: 8 آلاف توكن في الدقيقة هي اللي بتوقفنا، مش الطلبات.
  { id: 'openai/gpt-oss-120b', provider: 'groq', rpm: 30, tpm: 8000, perDay: 1000, perDayTokens: 200000, vision: false, minOutputTokens: 64 },
  { id: 'openai/gpt-oss-20b', provider: 'groq', rpm: 30, tpm: 8000, perDay: 1000, perDayTokens: 200000, vision: false, minOutputTokens: 64 },
  { id: 'qwen/qwen3.8-27b', provider: 'groq', rpm: 30, tpm: 8000, perDay: 1000, perDayTokens: 200000, vision: true, minOutputTokens: 64 },
];

const byId = new Map(MODELS.map((model) => [model.id, model]));

export function modelById(id) {
  return byId.get(id) || null;
}

// §4.1 القراءة: أول اتنين Gemini بحصة 500، وبعدهم qwen على Groq (الوحيد اللي بياخد صور)،
// وبعدهم الموديلات النادرة (20 في اليوم) كشبكة أمان.
export const OCR_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'qwen/qwen3.8-27b',
  'gemini-2.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3-flash-preview',
  'gemini-4-hydrogen',
];

// §4.2 التوليد: Gemini أول، وبعده Groq التلاتة، وبعدهم النادر، والجيمّا آخر واحد.
export const GEN_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'gemini-2.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3-flash-preview',
  'gemini-4-hydrogen',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it',
];

export const CHAINS = { ocr: OCR_CHAIN, gen: GEN_CHAIN };

// §6.4 الحجز: 60% للقراءة، 30% للتوليد، 10% احتياطي. المجموع 100% فمجموع الوظائف
// ما بيعديش حصة الموديل، وده اللي بيخلي سقف كل وظيفة لوحده كفاية.
export const SHARES = { ocr: 0.6, gen: 0.3, reserve: 0.1 };

// §5 القواعد
export const MAX_ATTEMPTS_PER_MODEL = 2;
export const INTERACTIVE_MAX_MODELS = 3;
// سقف الطلب التفاعلي. قابل للتغيير من البيئة عشان الفحص يقدر يعديه من غير ما
// يستنى ٢٠ ثانية حقيقية؛ الافتراضي في الإنتاج ٢٠ ثانية زي ما هو.
export const INTERACTIVE_DEADLINE_MS = Number(process.env.GEN_DEADLINE_MS) || 20000;
export const GROQ_SKIP_TOKENS = 6000;
export const RATE_RETRY_AFTER_MS = 20000;

export function chainFor(purpose) {
  const ids = CHAINS[purpose] || GEN_CHAIN;
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

export function capFor(model, purpose) {
  const share = SHARES[purpose] ?? SHARES.reserve;
  const cap = Math.floor(model.perDay * share);
  return Math.max(1, cap);
}

// §6.3 يوم الحصة: Gemini بيتجدد 12 بالليل بتوقيت المحيط الهادي، وGroq يوم UTC
// لحد ما الهيدر يقول وقت التجديد الحقيقي.
export function dayKeyFor(provider, now = new Date()) {
  if (provider === 'gemini') {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }
  return now.toISOString().slice(0, 10);
}

// بداية يوم الحصة كوقت حقيقي، عشان الواجهة تقول «هيرجع الساعة كام».
// بنمشي بالوقت لحد ما يوم المحيط الهادي يتغير، وبعدين بننصّف عشان نلاقي اللحظة بالظبط.
export function nextResetFor(provider, now = new Date()) {
  if (provider !== 'gemini') {
    const next = new Date(now);
    next.setUTCHours(24, 0, 0, 0);
    return next;
  }
  const today = dayKeyFor('gemini', now);
  const step = 30 * 60 * 1000;
  let t = now.getTime();
  const limit = t + 36 * 60 * 60 * 1000;
  while (t < limit && dayKeyFor('gemini', new Date(t)) === today) t += step;
  let a = t - step;
  let b = t;
  while (b - a > 1000) {
    const mid = Math.floor((a + b) / 2);
    if (dayKeyFor('gemini', new Date(mid)) === today) a = mid;
    else b = mid;
  }
  return new Date(b);
}
