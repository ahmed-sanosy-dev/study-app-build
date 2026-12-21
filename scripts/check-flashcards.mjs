// اختبار فك رد الفلاش كاردز: نفس قواعد الكويز — مفيش اختراع ومفيش كروت مكررة.
import { buildFlashcardsPrompt, parseFlashcards, FLASHCARD_SIZE } from '../lib/models/prompt.mjs';

const pages = [
  { number: 1, text: 'القلب عضلة مجوفة بتضخ الدم لكل الجسم، والأذين الأيمن بيستقبل الدم الوريدي.' },
  { number: 2, text: 'البطين الأيسر أقوى حجرة في القلب لأنه بيضخ الدم للدورة الكبيرة.' },
];
const pageNumbers = [1, 2];

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ok  ', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};

// 1) البرومبت
const p = buildFlashcardsPrompt({ pages, level: 'standard', title: 'القلب' });
check('prompt has card count', p.request.text.includes(String(FLASHCARD_SIZE)));
check('prompt carries page numbers', p.request.text.includes('[صفحة 1]') && p.request.text.includes('[صفحة 2]'));
check('prompt asks for JSON', p.request.json === true);
check('pageNumbers collected', JSON.stringify(p.pageNumbers) === '[1,2]');

// 2) رد سليم
const good = JSON.stringify({
  cards: [
    { front: 'إيه وظيفة القلب؟', back: 'عضلة مجوفة بتضخ الدم لكل الجسم.', concept: 'القلب', page_number: 1 },
    { front: 'أقوى حجرة في القلب؟', back: 'البطين الأيسر.', concept: 'الغرف', page_number: 2 },
  ],
});
const g = parseFlashcards(good, { pageNumbers });
check('two valid cards', g.ok && g.cards.length === 2);
check('card keeps page', g.cards[1].pageNumber === 2);

// 3) صفحة مش في المحاضرة → بتتشال
const wrongPage = parseFlashcards(
  JSON.stringify({ cards: [{ front: 'سؤال', back: 'جواب', page_number: 99 }] }),
  { pageNumbers },
);
check('unknown page dropped', wrongPage.ok && wrongPage.cards.length === 0 && wrongPage.dropped[0].reason === 'page');

// 4) إجابة «مش موجود في المحاضرة» → بتتشال
const missing = parseFlashcards(
  JSON.stringify({ cards: [{ front: 'سؤال', back: 'مش موجود في المحاضرة', page_number: 1 }] }),
  { pageNumbers },
);
check('not-in-lecture dropped', missing.ok && missing.cards.length === 0 && missing.dropped[0].reason === 'not-in-lecture');

// 5) تكرار → واحد بس
const dup = parseFlashcards(
  JSON.stringify({
    cards: [
      { front: 'إيه وظيفة القلب؟', back: 'أ', page_number: 1 },
      { front: 'إيه  وظيفة القلب؟', back: 'ب', page_number: 1 },
    ],
  }),
  { pageNumbers },
);
check('duplicate dropped', dup.ok && dup.cards.length === 1 && dup.dropped.some((d) => d.reason === 'duplicate'));

// 6) شكل ناقص → بيتشال
const bad = parseFlashcards(JSON.stringify({ cards: [{ front: 'بلا ضهر', page_number: 1 }] }), { pageNumbers });
check('missing back dropped', bad.ok && bad.cards.length === 0 && bad.dropped[0].reason === 'shape');

// 7) رد مش JSON
const junk = parseFlashcards('معلش مش هقدر', { pageNumbers });
check('unparsable reported', junk.ok === false && junk.code === 'unparsable');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
