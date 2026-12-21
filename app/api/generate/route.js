// توليد مادة المذاكرة: كويز + ملخص + شرح لمحاضرة.
// مسارين في نفس الراوت:
//  - محاضرة على السيرفر: بناخد sourceId، ولو المخرج متخزن بنفس المستوى بنرجّعه من غير توليد.
//  - محاضرة محلية: المتصفح بيبعت الصفحات نفسها، والنتيجة بترجع له وهو اللي بيخزنها،
//    ومفيش أي صف بيتكتب على السيرفر. المفتاح ما بيخرجش من السيرفر في الحالتين.
import { NextResponse } from 'next/server';
import { withUser } from '../../../lib/auth.mjs';
import { generateForSource, listStoredLevels, queueGeneration, readStored } from '../../../lib/generate.mjs';
import { keysFromRequest, runChain } from '../../../lib/models/chain.mjs';
import { buildGenerationPrompt, normalizeLevel, parseGeneration } from '../../../lib/models/prompt.mjs';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const url = new URL(request.url);
  const sourceId = url.searchParams.get('sourceId');
  const levelParam = url.searchParams.get('level');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'مفيش محاضرة' }, { status: 400 });
  // من غير level: بنرجّع المستويات اللي ليها مخرج مخزن، عشان اللوحة تفتح على واحد منها.
  if (!levelParam) {
    const levels = await withUser(() => listStoredLevels({ sourceId }));
    if (levels === null) return NextResponse.json({ ok: false, error: 'لسه' }, { status: 401 });
    return NextResponse.json({ ok: true, levels });
  }
  const level = normalizeLevel(levelParam);
  const stored = await withUser(() => readStored({ sourceId, level }));
  if (stored === null) return NextResponse.json({ ok: false, error: 'لسه' }, { status: 401 });
  // اللي راجع من المخزن بيتعلم «متخزن» عشان الشاشة ماتقولش «اتولّد دلوقتي» وهو متخزن.
  return NextResponse.json({ ok: true, stored: stored ? { ...stored, reused: true } : stored });
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'مفيش بيانات' }, { status: 400 });
  }
  const level = normalizeLevel(body?.level);
  // مفتاح المستخدم من الهيدر، والـenv بديل — والاتنين مش موجودين يعني no-key صريحة
  // بدل رسالة «الحصة خلصت» اللي بتلخبط لما يكون السبب إن مفيش مفتاح أصلًا.
  const keys = keysFromRequest(request);
  if (!keys.gemini && !keys.groq) {
    return NextResponse.json({ ok: false, code: 'no-key', error: 'محتاج مفتاح موديل من الإعدادات' }, { status: 200 });
  }

  // ---------- الوضع المحلي: الصفحات جاية من المتصفح ----------
  if (Array.isArray(body?.pages) && body.pages.length) {
    const pages = body.pages
      .map((page) => ({ number: Number(page?.number), text: String(page?.text || '') }))
      .filter((page) => Number.isFinite(page.number) && page.text.trim().length >= 10);
    if (!pages.length) return NextResponse.json({ ok: false, error: 'مفيش نص في المحاضرة' }, { status: 400 });
    const prompt = buildGenerationPrompt({ pages, level, title: String(body?.title || '') });
    const result = await runChain({
      purpose: 'gen',
      request: prompt.request,
      tokensEstimate: prompt.tokensEstimate,
      interactive: true,
      keys,
    });
    if (!result.ok) {
      return NextResponse.json({
        ok: false,
        paused: !!result.exhausted,
        resumeAt: result.resumeAt || null,
        movedToBackground: !!result.movedToBackground,
        attempts: result.attempts,
      });
    }
    const parsed = parseGeneration(result.text, { pageNumbers: prompt.pageNumbers, title: String(body?.title || '') });
    if (!parsed.ok || !parsed.questions.length) {
      return NextResponse.json({ ok: false, error: 'مش قادرين نطلع أسئلة من المحاضرة دي', dropped: parsed.dropped || [] });
    }
    return NextResponse.json({
      ok: true,
      level,
      model: result.model,
      tokens: (result.tokensIn || 0) + (result.tokensOut || 0),
      summary: parsed.summary,
      explanation: parsed.explanation,
      questions: parsed.questions,
      dropped: parsed.dropped,
    });
  }

  // ---------- محاضرة على السيرفر ----------
  const sourceId = String(body?.sourceId || '');
  if (!sourceId) return NextResponse.json({ ok: false, error: 'مفيش محاضرة' }, { status: 400 });
  const payload = await withUser(async (user) => {
    const out = await generateForSource({ sourceId, level, ownerId: user.id, keys, interactive: true });
    if (out.ok) return { status: 200, body: out };
    if (out.movedToBackground) {
      const queued = await queueGeneration({ sourceId, level, ownerId: user.id });
      return { status: 202, body: { ok: false, queued: true, artifactId: queued?.id || null } };
    }
    return {
      status: 200,
      body: {
        ok: false,
        paused: !!out.paused,
        resumeAt: out.resumeAt || null,
        reason: out.reason || null,
        attempts: out.attempts || [],
      },
    };
  });
  if (!payload) return NextResponse.json({ ok: false, error: 'مش مسجل دخول' }, { status: 401 });
  return NextResponse.json(payload.body, { status: payload.status });
}
