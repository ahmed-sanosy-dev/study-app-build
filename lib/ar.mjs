// العدّاد العربي: المثنى من غير رقم قبله، و٣–١٠ جمع، و١١+ (والصفر) مفرد.
// مثال: pluralizeAr(2, 'سؤال واحد', 'سؤالان', 'أسئلة') → «سؤالان»
//        pluralizeAr(3, 'سؤال واحد', 'سؤالان', 'أسئلة') → «3 أسئلة»
//        pluralizeAr(14, 'يوم واحد', 'يومين', 'أيام') → «14 يوم»
//        pluralizeAr(0, 'مادة واحدة', 'مادتين', 'مواد') → «0 مادة»
export function pluralizeAr(n, one, two, many) {
  const num = Number(n);
  const value = Number.isFinite(num) ? Math.trunc(num) : 0;
  if (value === 1) return one;
  if (value === 2) return two;
  if (value >= 3 && value <= 10) return `${value} ${many}`;
  // ١١ وأكثر (والصفر) بياخدوا المفرد: «14 يوم» مش «14 يوم واحد».
  const singular = String(one).replace(/\s+(واحدة|واحد)$/, '');
  return `${value} ${singular}`;
}
