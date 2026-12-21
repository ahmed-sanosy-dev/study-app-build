// بوابة المرحلة ٦: التوليد والتمريرة التانية.
// بتشتغل بمزود وهمي (setProviderOverride) عشان تختبر السلسلة والعد وربط الصفحات
// من غير ما تصرف حصة حقيقية، وبتقرا اللي اتخزن في القاعدة نفسه.
import fs from 'node:fs';
import path from 'node:path';
import { asUser, query } from '../lib/db.mjs';
import { extractPdf } from '../lib/pdf.js';
import { generateForSource, listStoredLevels, readStored } from '../lib/generate.mjs';
import { pageNeedsSecondPass, runOcrChunk, runOcrSecondPass } from '../lib/ocr-run.mjs';
import { setProviderOverride, clearProviderOverride } from '../lib/models/providers.mjs';
import { dayKeyFor, modelById, capFor, chainFor } from '../lib/models/catalog.mjs';
import { clearCache } from '../lib/models/quota.mjs';

const problems = [];
const ok = (line) => console.log('gen: ' + line);
const fail = (line) => {
  problems.push(line);
  console.error('gen: FAIL — ' + line);
};

const FIXTURES = path.join(process.cwd(), 'test', 'fixtures');
const STORAGE = path.join(process.cwd(), 'data', 'storage');

function fakeQuiz(pageNumbers, count = 20) {
  const questions = [];
  for (let i = 0; i < count; i++) {
    const page = pageNumbers[i % pageNumbers.length];
    questions.push({
      type: i % 3 === 0 ? 'mcq' : i % 3 === 1 ? 'truefalse' : 'short',
      prompt: 'سؤال رقم ' + (i + 1),
      choices: i % 3 === 0 ? ['أ', 'ب', 'ج', 'د'] : undefined,
      answer: 'الإجابة ' + (i + 1),
      explanation: 'شرح قصير',
      concept: 'مفهوم ' + ((i % 4) + 1),
      page_number: page,
    });
  }
  // سؤالين برقم صفحة مش موجود: لازم يتشالوا مش يتصلحوا
  questions.push({ type: 'short', prompt: 'سؤال بصفحة غلط', answer: 'حاجة', page_number: 999 });
  questions.push({ type: 'short', prompt: 'سؤال من غير صفحة', answer: 'حاجة' });
  return JSON.stringify({ summary: 'ملخص تجريبي', explanation: 'شرح تجريبي', questions });
}

let calls = 0;
let topUpTitle = null;
let emptyAnswer = false;
let sawCountedBeforeCall = null;
let ocrCalls = 0;

setProviderOverride(async ({ model, request }) => {
  calls++;
  // العد لازم يكون حصل قبل النداء: بنقرا الصف جوّه المزود نفسه
  const dayKey = dayKeyFor(model.provider);
  const rows = await query(
    'select coalesce(sum(requests_used),0)::int as used from model_usage where provider=$1 and model_id=$2 and day_key=$3',
    [model.provider, model.id, dayKey],
  );
  sawCountedBeforeCall = Number(rows[0]?.used) || 0;
  if ((request.images || []).length) {
    ocrCalls++;
    if (emptyAnswer) return { ok: true, text: 'فاضية', tokensIn: 1200, tokensOut: 5 };
    return { ok: true, text: 'نص الصفحة بعد القراءة التانية', tokensIn: 1200, tokensOut: 40 };
  }
  const pages = request.text.match(/\[صفحة (\d+)\]/g)?.map((tag) => Number(tag.replace(/\D/g, ''))) || [1];
  // طلب التكميل: بيرجع الناقص بس
  if (String(request.text).includes('مكمّلين لكويز موجود')) {
    const filler = [1, 2].map((n) => ({
      type: 'short',
      prompt: 'سؤال تكميلي ' + n,
      answer: 'إجابة تكميلية ' + n,
      explanation: 'شرح',
      concept: 'مفهوم تكميلي',
      page_number: pages[0],
    }));
    return { ok: true, text: JSON.stringify({ questions: filler }), tokensIn: 400, tokensOut: 200 };
  }
  // محاضرة التكميل: أول رد ناقص (١٨)، والتكميل بيكمّلها
  if (topUpTitle && String(request.text).includes(topUpTitle)) {
    return { ok: true, text: fakeQuiz(pages, 18), tokensIn: 900, tokensOut: 600 };
  }
  return { ok: true, text: fakeQuiz(pages), tokensIn: 900, tokensOut: 700 };
});


// PDF صناعي: صفحة مليانة حبر ومن غير أي نص. ده نفس اللي بيحصل في صورة محاضرة
// الموبايل: tesseract بيطلع صفر كلام وبيدّي ثقة عالية.
function makeInkOnlyPdf(pageCount) {
  const objects = [];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  const kids = [];
  for (let i = 0; i < pageCount; i++) kids.push(3 + i * 2 + ' 0 R');
  objects.push('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pageCount + ' >>');
  for (let i = 0; i < pageCount; i++) {
    const stream = '0 0 0 rg 40 40 515 762 re f\n0.2 0.2 0.2 rg 60 60 220 140 re f\n';
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> /Contents ' + (4 + i * 2) + ' 0 R >>');
    objects.push('<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + 'endstream');
  }
  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += i + 1 + ' 0 obj\n' + objects[i] + '\nendobj\n';
  }
  const xrefStart = Buffer.byteLength(out, 'latin1');
  out += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  for (const offset of offsets) out += String(offset).padStart(10, '0') + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}

async function cleanup(marker) {
  await query('delete from sources where title like $1', [marker + '%']);
  await query('delete from model_usage');
  await query('delete from model_events');
  clearCache();
}

const stamp = Date.now().toString(36);
const sourceTitle = 'gen-check-' + stamp;
const scanTitle = 'gen-check-scan-' + stamp;

try {
  // بداية نضيفة: عدادات وسجل من غير بقايا فحص قديم
  await query('delete from model_usage');
  await query('delete from model_events');
  clearCache();
  const subject = (await query('select id, team_id, owner_id from subjects limit 1'))[0];
  if (!subject) throw new Error('مفيش مادة في قاعدة التطوير — شغّل البذور الأول');

  const parsed = await extractPdf(fs.readFileSync(path.join(FIXTURES, 'text-lecture.pdf')));
  const created = await query(
    `insert into sources (subject_id, team_id, owner_id, scope, title, kind, page_count, status)
     values ($1,$2,$3,'team',$4,'pdf',$5,'extracted') returning id`,
    [subject.id, subject.team_id, subject.owner_id, sourceTitle, parsed.pages.length],
  );
  const sourceId = created[0].id;
  for (const page of parsed.pages) {
    await query('insert into pages (source_id, number, text) values ($1,$2,$3)', [sourceId, page.number, page.text]);
  }

  // ---------- 1) كل سؤال مربوط بصفحة موجودة ----------
  const first = await generateForSource({ sourceId, level: 'standard', keys: { gemini: 'x', groq: 'x' } });
  if (!first.ok) fail('التوليد مارجعش نتيجة: ' + (first.reason || ''));
  else {
    const stored = await query(
      'select page_number, concept, type from quiz_questions q join artifacts a on a.id = q.artifact_id where a.source_id = $1',
      [sourceId],
    );
    const validPages = new Set(parsed.pages.map((page) => page.number));
    const bad = stored.filter((row) => !validPages.has(row.page_number));
    if (bad.length) fail('في أسئلة برقم صفحة مش في المحاضرة: ' + bad.length);
    else ok('كل سؤال مربوط بصفحة موجودة: ' + stored.length + ' سؤال');
    if (stored.length !== 20) fail('عدد الأسئلة ' + stored.length + ' مش 20 (السؤالين الغلط لازم يتشالوا)');
    else ok('الأسئلة اللي برقم صفحة غلط أو من غير صفحة اتشالت: 2');
    const noConcept = stored.filter((row) => !row.concept);
    if (noConcept.length) fail('في سؤال من غير مفهوم: ' + noConcept.length);
    else ok('كل سؤال عليه مفهوم');
    if (!sawCountedBeforeCall) fail('العداد مازادش قبل النداء');
    else ok('العداد زاد قبل النداء (' + sawCountedBeforeCall + ' طلب)');
  }

  // ---------- 2) نفس المحاضرة بنفس المستوى من غير نداء تاني ----------
  const callsBefore = calls;
  const again = await generateForSource({ sourceId, level: 'standard', keys: { gemini: 'x', groq: 'x' } });
  if (!again.ok || !again.reused) fail('التاني مش متخزن');
  else if (calls !== callsBefore) fail('اتعمل نداء تاني للموديل مع إن المخرج متخزن');
  else ok('نفس المحاضرة بنفس المستوى رجعت من المخزن من غير نداء (' + again.questions.length + ' سؤال)');

  // ---------- 3) السلسلة بتقع على اللي بعده لما الحصة تخلص ----------
  const firstModel = chainFor('gen')[0];
  const dayKey = dayKeyFor(firstModel.provider);
  await query(
    `insert into model_usage (provider, model_id, day_key, purpose, requests_used)
     values ($1,$2,$3,'gen',$4)
     on conflict (provider, model_id, day_key, purpose) do update set requests_used = $4`,
    [firstModel.provider, firstModel.id, dayKey, capFor(firstModel, 'gen')],
  );
  clearCache();
  const fallback = await generateForSource({ sourceId, level: 'deep', keys: { gemini: 'x', groq: 'x' } });
  if (!fallback.ok) fail('السلسلة مالقيتش موديل تاني: ' + (fallback.reason || ''));
  else if (fallback.model === firstModel.id) fail('رد من نفس الموديل اللي حصته خلصت');
  else ok('الحصة خلصت على ' + firstModel.id + ' والسلسلة كملت على ' + fallback.model);
  const skipEvent = await query(
    "select count(*)::int as n from model_events where model_id = $1 and reason = 'cap'",
    [firstModel.id],
  );
  if (!Number(skipEvent[0]?.n)) fail('مفيش سجل للانتقال بسبب الحصة');
  else ok('الانتقال متسجل في model_events بسبب cap');

  // ---------- 4) التمريرة التانية بتحسّن صفحة صعبة وبتسيب الفاضية ----------
  fs.mkdirSync(STORAGE, { recursive: true });
  fs.copyFileSync(path.join(FIXTURES, 'scanned-lecture.pdf'), path.join(STORAGE, 'gen-check-scan.pdf'));
  const scan = await query(
    `insert into sources (subject_id, team_id, owner_id, scope, title, kind, storage_path, page_count, status)
     values ($1,$2,$3,'team',$4,'pdf','gen-check-scan.pdf',5,'ocr_needed') returning id`,
    [subject.id, subject.team_id, subject.owner_id, scanTitle],
  );
  const scanId = scan[0].id;
  // التمريرة الأولى الحقيقية: tesseract على الملف. الصفحة 2 فيها حبر وثقتها واطية،
  // والصفحة 3 فاضية. القاعدة: اللي بيتعلم «محتاج مراجعة» هو اللي فيه حبر بس.
  const firstPass = await runOcrChunk({ sourceId: scanId, chunk: 5, deadlineMs: 90000 });
  if (!firstPass.ok) fail('التمريرة الأولى ماشتغلتش: ' + (firstPass.code || ''));
  const marked = await query(
    'select number, needs_review, ocr_confidence from pages where source_id = $1 order by number',
    [scanId],
  );
  const pageTwo = marked.find((row) => row.number === 2);
  const pageThree = marked.find((row) => row.number === 3);
  if (!pageTwo?.needs_review) fail('الصفحة اللي فيها حبر وثقتها واطية ماتعلمتش إنها محتاجة مراجعة');
  else ok('الصفحة الصعبة (حبر + ثقة ' + Math.round(pageTwo.ocr_confidence) + ') اتعلمت إنها محتاجة مراجعة');
  if (pageThree?.needs_review) fail('صفحة فاضية من غير حبر اتعلمت إنها محتاجة مراجعة');
  else ok('الصفحة الفاضية (من غير حبر) ماتعلمتش إنها محتاجة مراجعة');
  const ocrBefore = ocrCalls;
  const second = await runOcrSecondPass({ sourceId: scanId, chunk: 3, keys: { gemini: 'x', groq: 'x' } });
  if (!second.ok) fail('التمريرة التانية ماشتغلتش: ' + (second.reason || second.code || ''));
  const page2 = (await query('select text, ocr_pass, needs_review, ocr_model from pages where source_id = $1 and number = 2', [scanId]))[0];
  const page3 = (await query('select text, needs_review, ocr_pass from pages where source_id = $1 and number = 3', [scanId]))[0];
  const page3Before = 'نص أولي للصفحة 3';
  if (!String(page2?.text || '').includes('القراءة التانية')) fail('الصفحة الصعبة ماتحسنتش');
  else ok('الصفحة الصعبة اتحسنت بالتمريرة التانية (' + page2.ocr_model + ')');
  if (page2?.needs_review) fail('الصفحة الصعبة لسه متعلّمة إنها محتاجة مراجعة بعد ما اتحسنت');
  if (ocrCalls - ocrBefore !== 1) fail('عدد نداءات التمريرة التانية ' + (ocrCalls - ocrBefore) + ' مش 1 (الفاضية لازم ماتتبعتش)');
  else ok('الصفحة الفاضية (من غير حبر) ماتبعتتش للموديل');
  if (String(page3?.text || '').trim().length && page3?.ocr_pass === 2) fail('الصفحة الفاضية اتبعتت للموديل من غير داعي');
  else ok('نص الصفحة الفاضية فضل زي ما هو');

  // ---------- 8) الكويز ما ينقصش عن ٢٠: طلب تكميل واحد لما الفلترة تشيل أسئلة ----------
  await query('delete from model_usage');
  await query('delete from model_events');
  clearCache();
  const topTitle = 'gen-check-topup-' + stamp;
  const topSource = await query(
    `insert into sources (subject_id, team_id, owner_id, scope, title, kind, page_count, status)
     values ($1,$2,$3,'team',$4,'pdf',$5,'extracted') returning id`,
    [subject.id, subject.team_id, subject.owner_id, topTitle, parsed.pages.length],
  );
  const topId = topSource[0].id;
  for (const page of parsed.pages) {
    await query('insert into pages (source_id, number, text) values ($1,$2,$3)', [topId, page.number, page.text]);
  }
  topUpTitle = topTitle;
  const callsBeforeTopUp = calls;
  const topRun = await generateForSource({ sourceId: topId, level: 'standard', keys: { gemini: 'x', groq: 'x' } });
  topUpTitle = null;
  if (!topRun.ok) fail('التكميل ماشتغلش: ' + (topRun.reason || ''));
  else if (topRun.questions?.length !== 20) fail('الكويز بعد التكميل ' + (topRun.questions?.length || 0) + ' سؤال مش ٢٠');
  else ok('الكويز كمل لـ٢٠ سؤال بطلب تكميل واحد (' + (calls - callsBeforeTopUp) + ' نداء)');
  if (calls - callsBeforeTopUp !== 2) fail('عدد النداءات في التكميل ' + (calls - callsBeforeTopUp) + ' مش ٢');
  const storedTop = await query('select count(*)::int as n from quiz_questions where artifact_id = $1', [topRun.artifactId]);
  if (Number(storedTop[0]?.n) !== 20) fail('المخزن فيه ' + storedTop[0]?.n + ' سؤال بعد التكميل');
  else ok('الـ٢٠ سؤال اتخزنوا كاملين بعد التكميل');

  // ---------- 9) عدادات الحصص وسجل الانتقالات مقفولين على جلسة المستخدم (0007) ----------
  let readError = null;
  try {
    await asUser(subject.owner_id, async () => {
      await query('select 1 from model_usage limit 1');
    });
  } catch (err) {
    readError = String(err?.message || err);
  }
  if (!readError) fail('جلسة المستخدم قدرت تقرا model_usage');
  else if (!/permission denied|صلاحية/i.test(readError)) fail('القفل مش بسبب الصلاحيات: ' + readError);
  else ok('جلسة المستخدم مش قادرة تقرا عدادات الحصص');

  let writeError = null;
  try {
    await asUser(subject.owner_id, async () => {
      await query("insert into model_events (purpose, model_id, reason, status) values ('gen','x','y','z')");
    });
  } catch (err) {
    writeError = String(err?.message || err);
  }
  if (!writeError) fail('جلسة المستخدم قدرت تكتب في model_events');
  else if (!/permission denied|صلاحية/i.test(writeError)) fail('القفل مش بسبب الصلاحيات: ' + writeError);
  else ok('جلسة المستخدم مش قادرة تكتب في سجل الانتقالات');

  const usageRows = await query('select coalesce(sum(requests_used),0)::int as n from model_usage');
  if (!Number(usageRows[0]?.n)) fail('العدادات مش بتتكتب من السيرفر بعد الإغلاق');
  else ok('العدادات بتتكتب من السيرفر (' + usageRows[0].n + ' طلب)');

  // ---------- 10) قائمة المستويات المخزنة (اللوحة بتفتح على واحد منها) ----------
  const levelsAfter = await listStoredLevels({ sourceId: topId });
  if (!levelsAfter.length || levelsAfter[0].level !== 'standard') {
    fail('قائمة المستويات المخزنة مش صح: ' + JSON.stringify(levelsAfter));
  } else ok('قائمة المستويات المخزنة بترجع الأحدث (' + levelsAfter.map((row) => row.level).join(', ') + ')');

  // ---------- 11) صفحة فيها حبر ونصها فاضي: لازم تروح التمريرة التانية ----------
  if (!pageNeedsSecondPass({ confidence: 95, inkRatio: 0.4, text: '' })) fail('صفحة ثقتها ٩٥ وفيها حبر ونصها فاضي ماتعلمتش');
  else ok('صفحة ثقتها ٩٥ ونصها فاضي بتتعلم إنها محتاجة مراجعة');
  if (pageNeedsSecondPass({ confidence: 95, inkRatio: 0.4, text: 'نص المحاضرة الحقيقي اللي اتقرا صح' })) fail('صفحة مقروءة اتعلمت إنها محتاجة مراجعة');
  else ok('صفحة مقروءة بثقة عالية ماتبعتتش');
  if (pageNeedsSecondPass({ confidence: 12, inkRatio: 0.0002, text: '' })) fail('صفحة من غير حبر اتبعتت للتمريرة التانية');
  else ok('صفحة من غير حبر ماتبعتتش');

  fs.writeFileSync(path.join(STORAGE, 'gen-check-ink.pdf'), makeInkOnlyPdf(2));
  const inkSource = await query(
    `insert into sources (subject_id, team_id, owner_id, scope, title, kind, storage_path, page_count, status)
     values ($1,$2,$3,'team',$4,'pdf','gen-check-ink.pdf',2,'ocr_needed') returning id`,
    [subject.id, subject.team_id, subject.owner_id, 'gen-check-ink-' + stamp],
  );
  const inkId = inkSource[0].id;
  const inkFirst = await runOcrChunk({ sourceId: inkId, chunk: 2, deadlineMs: 90000 });
  if (!inkFirst.ok) fail('قراءة ملف الحبر ماشتغلتش: ' + (inkFirst.code || ''));
  const inkPages = await query('select number, text, ocr_confidence, needs_review from pages where source_id = $1 order by number', [inkId]);
  const unflagged = inkPages.filter((page) => !page.needs_review);
  if (unflagged.length) {
    fail('صفحة حبر من غير نص ماتعلمتش محتاجة مراجعة: ' + JSON.stringify(inkPages.map((p) => ({ n: p.number, conf: p.ocr_confidence, chars: String(p.text || '').length }))));
  } else ok('صفحتين حبر من غير نص اتعلموا محتاجين مراجعة (ثقة: ' + inkPages.map((p) => p.ocr_confidence).join(', ') + ')');

  const ocrBeforeInk = ocrCalls;
  const inkSecond = await runOcrSecondPass({ sourceId: inkId, chunk: 1, keys: { gemini: 'x' } });
  if (!inkSecond.read) fail('التمريرة التانية مابعتتش صفحة الحبر');
  if (ocrCalls - ocrBeforeInk !== 1) fail('نداءات الموديل لصفحة الحبر ' + (ocrCalls - ocrBeforeInk) + ' مش 1');
  const inkAfter = (await query('select number, text, ocr_confidence, ocr_confidence_first_pass, ocr_model, ocr_pass from pages where source_id = $1 and number = 1', [inkId]))[0];
  if (!String(inkAfter?.text || '').includes('القراءة التانية')) fail('نص صفحة الحبر ماجاش من الموديل');
  if (!inkAfter?.ocr_model) fail('الصفحة اللي الموديل قراها مافيهاش اسم الموديل');
  else ok('اسم الموديل اتسجل: ' + inkAfter.ocr_model);
  if (inkAfter?.ocr_confidence !== null) fail('الثقة فضلت ' + inkAfter?.ocr_confidence + ' بعد ما النص بقى من الموديل');
  else ok('الثقة بقت null بعد القراءة التانية، وثقة التمريرة الأولى محفوظة (' + inkAfter?.ocr_confidence_first_pass + ')');

  emptyAnswer = true;
  const inkEmpty = await runOcrSecondPass({ sourceId: inkId, chunk: 1, keys: { gemini: 'x' } });
  emptyAnswer = false;
  const inkPageTwo = (await query('select number, ocr_model, ocr_pass from pages where source_id = $1 and number = 2', [inkId]))[0];
  if (!inkEmpty.read) fail('الصفحة التانية من ملف الحبر ماتبعتتش للموديل');
  if (!inkPageTwo?.ocr_model) fail('فرع «فاضية» ماسجّلش الموديل');
  else ok('فرع «فاضية» سجّل الموديل (' + inkPageTwo.ocr_model + ')');

  // ---------- 12) سجل الانتقالات بيفضل بعد ما المحاضرة تتمسح (0008) ----------
  const eventIds = (await query('select id from model_events where source_id = $1', [inkId])).map((row) => row.id);
  if (!eventIds.length) fail('مفيش سجل انتقالات للمحاضرة قبل المسح');
  await query('delete from sources where id = $1', [inkId]);
  const survivors = await query('select id, source_id from model_events where id = any($1::bigint[])', [eventIds]);
  if (survivors.length !== eventIds.length) fail('السجل اتمسح مع المحاضرة: ' + survivors.length + ' من ' + eventIds.length);
  else if (survivors.some((row) => row.source_id !== null)) fail('السجل فضل مربوط بمحاضرة متمسوحة');
  else ok('سجل الانتقالات فضل بعد مسح المحاضرة (' + survivors.length + ' صف، والمرجع فاضي)');
} catch (err) {
  fail('الفحص وقع: ' + String(err?.message || err));
} finally {
  clearProviderOverride();
  await cleanup('gen-check-');
}

if (problems.length) {
  console.error('gen: ' + problems.length + ' مشكلة');
  process.exit(1);
}
console.log('gen: ok — كل سؤال مربوط بصفحته، المخرج المتخزن بيتعاد من غير نداء، العد قبل النداء، والسلسلة والتمريرة التانية شغالين');
process.exit(0);
