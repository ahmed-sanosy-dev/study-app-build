// قياس دقة القراءة: تطبيع عربي ثم مسافة تحرير على الحروف (CER) والكلمات (WER).
// التطبيع مقصود يبقى بسيط وثابت: تشكيل وتطويل وأشكال الألف والياء والتاء المربوطة.

export function normalize(text) {
  return (text || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[«»"'`،؛؟.,:!()\[\]{}<>\/\\|ـ-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Uint32Array(n + 1);
  let cur = new Uint32Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

export function score(hyp, ref) {
  const h = normalize(hyp);
  const r = normalize(ref);
  const hc = h.replace(/ /g, '');
  const rc = r.replace(/ /g, '');
  const cer = rc.length ? levenshtein(hc, rc) / rc.length : 0;
  const ht = h.split(' ').filter(Boolean);
  const rt = r.split(' ').filter(Boolean);
  const wer = rt.length ? levenshtein(ht, rt) / rt.length : 0;
  return { cer, wer, chars: rc.length, words: rt.length };
}
