// برومبت التوليد وفك الرد. القاعدة الحاكمة: كل سؤال مربوط برقم صفحة موجود في المحاضرة،
// ومفيش اختراع — اللي مش في المحاضرة بيتقال عليه «مش موجود في المحاضرة».

export const QUIZ_SIZE = 20;
export const MAX_PROMPT_CHARS = 120000;

export const LEVELS = {
  light: 'مختصر',
  standard: 'عادي',
  deep: 'مفصّل',
};

export function normalizeLevel(level) {
  return Object.prototype.hasOwnProperty.call(LEVELS, level) ? level : 'standard';
}

// تقدير التوكنات من عدد الحروف (للتصنيف بس، والعد الحقيقي من usage اللي بيرجع).
export function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 3) + 400;
}

// بنجهز نص المحاضرة بأرقام الصفحات، وبنقصّ لو عدّى السقف عشان الطلب ما يبقاش ضخم.
export function buildLectureText(pages) {
  const usable = (pages || [])
    .filter((page) => String(page.text || '').trim().length >= 10)
    .map((page) => ({ number: page.number, text: String(page.text).trim() }));
  let budget = MAX_PROMPT_CHARS;
  const parts = [];
  for (const page of usable) {
    const block = `[صفحة ${page.number}]\n${page.text}`;
    if (block.length > budget) break;
    budget -= block.length;
    parts.push(block);
  }
  return { text: parts.join('\n\n'), pageNumbers: usable.map((p) => p.number), truncated: budget <= 0 };
}

export function buildGenerationPrompt({ pages, level = 'standard', title = '', missing = 0, existingPrompts = [] }) {
  const lecture = buildLectureText(pages);
  const depth = LEVELS[normalizeLevel(level)];
  const system = [
    'انت مدرّس بيفهم المحاضرة اللي هتوصلك وبيجهز مواد مذاكرة منها.',
    'قواعد صارمة:',
    '1) كل حاجة بتكتبها لازم تكون من نص المحاضرة اللي اتوصلك. ممنوع تعتمد على معلوماتك العامة.',
    '2) لو المحاضرة مش فيها اللي يكفي لسؤال أو لجملة شرح، اكتب «مش موجود في المحاضرة» بدل ما تخترع.',
    '3) كل سؤال لازم يكون ليه رقم صفحة من اللي في المحاضرة، وده الرقم اللي النص بتاعه فيه.',
    '4) الأسئلة بصيغة مدرّس بيسأل: واضحة، قصيرة، ومفيهاش إجابة جوّاها.',
    '5) رد بـJSON صحيح بس، من غير أي كلام قبله أو بعده.',
  ].join('\n');

  const schema = `{
  "summary": "ملخص المحاضرة في فقرة أو فقرين",
  "explanation": "شرح مبسّط للمحاضرة زي ما مدرّس بيشرحها لطالب",
  "questions": [
    {
      "type": "mcq" | "truefalse" | "short",
      "prompt": "نص السؤال",
      "choices": ["اختيار 1", "اختيار 2", "اختيار 3", "اختيار 4"],
      "answer": "الإجابة الصحيحة (لـmcq نص الاختيار، ولـtruefalse: صح أو خطأ)",
      "explanation": "ليه ده الجواب، في سطر",
      "concept": "اسم المفهوم اللي السؤال بيقيسه",
      "page_number": 3
    }
  ]
}`;

  const text = [
    title ? `عنوان المحاضرة: ${title}` : '',
    `المستوى المطلوب: ${depth}.`,
    missing > 0
      ? `المطلوب: ${missing} سؤال زيادة بس، مكمّلين لكويز موجود. سيب summary و explanation فاضيين. ما تكررش أي سؤال من دول:\n${existingPrompts
          .slice(0, 30)
          .map((prompt) => '- ' + prompt)
          .join('\n')}`
      : `المطلوب: ${QUIZ_SIZE} سؤال متنوعين بين اختيار من متعدد وصح/خطأ وسؤال قصير، ومعاهم ملخص وشرح.`,
    'الأسئلة تتوزع على صفحات المحاضرة كلها مش أول صفحة بس.',
    '',
    'شكل الرد المطلوب (JSON بس):',
    schema,
    '',
    'نص المحاضرة بأرقام صفحاته:',
    lecture.text,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    request: { system, text, json: true, maxOutputTokens: 8192, temperature: 0.3 },
    tokensEstimate: estimateTokens(system + text),
    pageNumbers: lecture.pageNumbers,
    truncated: lecture.truncated,
  };
}

function stripFence(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) return raw.slice(start, end + 1);
  return raw;
}

const NOT_IN_LECTURE = 'مش موجود في المحاضرة';
const TYPES = new Set(['mcq', 'truefalse', 'short']);

// الفلترة هي اللي بتضمن القاعدة: أي سؤال من غير رقم صفحة حقيقي بيتشال، ومش بنخترعله رقم.
export function parseGeneration(text, { pageNumbers = [], title = '' } = {}) {
  const allowed = new Set(pageNumbers.map(Number));
  let data;
  try {
    data = JSON.parse(stripFence(text));
  } catch {
    return { ok: false, code: 'unparsable' };
  }
  const summary = String(data.summary || '').trim();
  const explanation = String(data.explanation || '').trim();
  const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
  const questions = [];
  const dropped = [];
  for (const item of rawQuestions) {
    const type = String(item?.type || '').trim();
    const prompt = String(item?.prompt || '').trim();
    const pageNumber = Number(item?.page_number);
    const answer = String(item?.answer || '').trim();
    if (!TYPES.has(type) || !prompt || !Number.isFinite(pageNumber)) {
      dropped.push({ reason: 'shape', prompt: prompt.slice(0, 60) });
      continue;
    }
    if (!allowed.has(pageNumber)) {
      dropped.push({ reason: 'page', prompt: prompt.slice(0, 60), page: pageNumber });
      continue;
    }
    if (!answer || answer.includes(NOT_IN_LECTURE)) {
      dropped.push({ reason: 'not-in-lecture', prompt: prompt.slice(0, 60) });
      continue;
    }
    const choices = type === 'mcq' ? (Array.isArray(item.choices) ? item.choices.map((c) => String(c).trim()).filter(Boolean) : []) : null;
    if (type === 'mcq' && choices.length < 2) {
      dropped.push({ reason: 'choices', prompt: prompt.slice(0, 60) });
      continue;
    }
    questions.push({
      type,
      prompt,
      choices,
      answer,
      explanation: String(item?.explanation || '').trim(),
      concept: String(item?.concept || '').trim() || 'عام',
      pageNumber,
    });
  }
  return { ok: true, summary, explanation, questions, dropped, title };
}
