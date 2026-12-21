// العدّ العربي في مكان واحد: 0 مفيش، 1 واحدة، 2 مثنى، 3-10 جمع، 11+ مفرد.
// أي عدّاد في التطبيق لازم يعدّي من هنا عشان الشارة والعنوان والوصف يقولوا نفس الكلام.
const RULES = {
  subject: { zero: 'مفيش مواد', one: 'مادة واحدة', two: 'مادتين', few: 'مواد', many: 'مادة' },
  lecture: { zero: 'مفيش محاضرات', one: 'محاضرة واحدة', two: 'محاضلتين', few: 'محاضرات', many: 'محاضرة' },
  page: { zero: 'مفيش صفحات', one: 'صفحة واحدة', two: 'صفحتين', few: 'صفحات', many: 'صفحة' },
  day: { zero: 'مفيش أيام', one: 'يوم واحد', two: 'يومين', few: 'أيام', many: 'يوم' },
  miss: { zero: 'ولا مرة', one: 'مرة واحدة', two: 'مرتين', few: 'مرات', many: 'مرة' },
  suggestion: { zero: 'مفيش اقتراحات', one: 'اقتراح واحد', two: 'اقتراحين', few: 'اقتراحات', many: 'اقتراح' },
  session: { zero: 'مفيش جلسات', one: 'جلسة واحدة', two: 'جلستين', few: 'جلسات', many: 'جلسة' },
  minute: { zero: 'مفيش دقايق', one: 'دقيقة واحدة', two: 'دقيقتين', few: 'دقايق', many: 'دقيقة' },
  question: { zero: 'مفيش أسئلة', one: 'سؤال واحد', two: 'سؤالين', few: 'أسئلة', many: 'سؤال' },
  folder: { zero: 'مفيش فولدرات', one: 'فولدر واحد', two: 'فولدرين', few: 'فولدرات', many: 'فولدر' },
  file: { zero: 'مفيش ملفات', one: 'ملف واحد', two: 'ملفين', few: 'ملفات', many: 'ملف' },
  point: { zero: 'مفيش نقاط', one: 'نقطة واحدة', two: 'نقطتين', few: 'نقاط', many: 'نقطة' },
};

export function countPhrase(n, kind) {
  const rules = RULES[kind];
  const abs = Math.abs(Math.trunc(Number(n) || 0));
  const tail = abs % 100;
  if (abs === 0) return rules.zero;
  if (abs === 1) return rules.one;
  if (abs === 2) return rules.two;
  if (tail >= 3 && tail <= 10) return abs + ' ' + rules.few;
  return abs + ' ' + rules.many;
}

export const subjectsCount = (n) => countPhrase(n, 'subject');
export const lecturesCount = (n) => countPhrase(n, 'lecture');
export const pagesCount = (n) => countPhrase(n, 'page');

// الاسم لوحده، لما الرقم بيتعرض في خانة مستقلة (زي إحصااءات الرئيسية)
export function countNoun(n, kind) {
  const rules = RULES[kind];
  const abs = Math.abs(Math.trunc(Number(n) || 0));
  const tail = abs % 100;
  if (abs === 0) return rules.few;
  if (tail >= 3 && tail <= 10) return rules.few;
  return rules.many;
}
