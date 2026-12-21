// العدّاد العربي: المثنى من غير رقم قبله، و٣–١٠ جمع، والباقي مفرد.
// مثال: pluralizeAr(2, 'سؤال واحد', 'سؤالان', 'أسئلة') → «سؤالان»
//        pluralizeAr(3, 'سؤال واحد', 'سؤالان', 'أسئلة') → «3 أسئلة»
//        pluralizeAr(0, 'مادة واحدة', 'مادتين', 'مواد') → «0 مادة»
export function pluralizeAr(n, one, two, many) {
  const num = Number(n);
  const value = Number.isFinite(num) ? Math.trunc(num) : 0;
  if (value === 1) return one;
  if (value === 2) return two;
  if (value >= 3 && value <= 10) return `${value} ${many}`;
  return `${value} ${one}`;
}
