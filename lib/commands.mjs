// «تنفيذ بلا سؤال»: أمر واحد بالعربي بيتحوّل لتنفيذ مباشر، من غير أي تأكيد.
// المطابقة حتمية (كلمات مفتاحية + أقرب اسم محاضرة) — مفيش موديل هنا،
// عشان الأمر يشتغل حتى لو مفيش مفتاح، ولو محتاج مفتاح بنقولها صريحة.
const INTENTS = [
  { key: 'review', words: ['راجع', 'مراجعة', 'المراجعة'], href: '/review', done: 'فتحت المراجعة المتباعدة' },
  { key: 'exam', words: ['امتحان', 'امتحني', 'محاكاة'], href: null, done: 'فتحت محاكاة الامتحان' },
  { key: 'progress', words: ['تقدمي', 'تقدم', 'إتقان', 'اتقان'], href: '/progress', done: 'فتحت تقدّمك' },
  { key: 'plan', words: ['خطة', 'خطط', 'جدول'], href: '/plan', done: 'فتحت الخطة' },
  { key: 'library', words: ['مكتبة', 'المكتبة', 'محاضراتي'], href: '/library', done: 'فتحت المكتبة' },
  { key: 'settings', words: ['إعدادات', 'اعدادات', 'مفتاح'], href: '/settings', done: 'فتحت الإعدادات' },
];

const GENERATORS = [
  { key: 'quiz', words: ['كويز', 'اختبار', 'أسئلة'] },
  { key: 'flashcards', words: ['كروت', 'فلاش', 'بطاقات'] },
  { key: 'essay', words: ['مقالي', 'مقالية'] },
  { key: 'mindmap', words: ['خريطة', 'خريطه'] },
];

function normalize(value) {
  return String(value || '')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

// أقرب محاضرة لاسم مذكور في الأمر: أعلى عدد كلمات مشتركة.
export function matchSource(text, sources = []) {
  const words = normalize(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  let best = null;
  for (const src of sources) {
    const title = normalize(src.title);
    const score = words.filter((w) => title.includes(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { src, score };
  }
  return best ? best.src : null;
}

export function parseCommand(text, { sources = [], nearestExamId = null } = {}) {
  const clean = normalize(text).trim();
  if (!clean) return { ok: false, code: 'empty', message: 'اكتب الأمر الأول.' };

  const gen = GENERATORS.find((g) => g.words.some((w) => clean.includes(normalize(w))));
  const source = matchSource(text, sources);

  if (gen) {
    if (!source) {
      return { ok: false, code: 'no-source', message: 'قولّي المحاضرة: اكتب جزء من اسمها مع الأمر.' };
    }
    return {
      ok: true,
      intent: 'generate:' + gen.key,
      href: '/sources/' + source.id + '?gen=' + gen.key,
      message: 'بفتح المحاضرة وأبدأ ' + gen.key,
      sourceId: source.id,
    };
  }

  const intent = INTENTS.find((i) => i.words.some((w) => clean.includes(normalize(w))));
  if (intent) {
    if (intent.key === 'exam') {
      if (!nearestExamId) return { ok: false, code: 'no-exam', message: 'مفيش امتحان متسجل. ضيف امتحان من صفحة الخطة.' };
      return { ok: true, intent: 'exam', href: '/exams/' + nearestExamId + '/simulate', message: intent.done };
    }
    return { ok: true, intent: intent.key, href: intent.href, message: intent.done };
  }

  if (source) {
    return { ok: true, intent: 'open', href: '/sources/' + source.id, message: 'فتحت ' + source.title };
  }

  return {
    ok: false,
    code: 'unknown',
    message: 'مش فاهم الأمر. جرّب: «راجع النهاردة» · «كويز <اسم المحاضرة>» · «امتحني» · «خطة».',
  };
}
