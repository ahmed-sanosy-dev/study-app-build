// رفع محاضرة محلية للسيرفر مرة واحدة: الملف + النص اللي اتقرا على الجهاز.
// نفس مسار الرفع العادي (saveUpload) فالبصمة بتشتغل: نفس الملف في نفس المادة
// مايتخزنش مرتين، وده اللي بيخلي تبديل الوضع والنشر idempotent.
import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import {
  myTeam,
  getSubject,
  findOrCreateSubject,
  appendPages,
  setSourceStatus,
} from '../../../../lib/repo.mjs';
import { saveUpload } from '../../../../lib/upload.mjs';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function POST(request) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: 'مفيش بيانات' }, { status: 400 });
  }

  const file = form.get('file');
  if (!file || typeof file === 'string' || !file.size) {
    return NextResponse.json({ ok: false, error: 'الملف ناقص' }, { status: 400 });
  }
  const subjectId = String(form.get('subjectId') || '');
  const subjectName = String(form.get('subjectName') || '').trim();
  const scope = form.get('scope') === 'team' ? 'team' : 'private';
  let pages = [];
  try {
    pages = JSON.parse(String(form.get('pages') || '[]'));
  } catch {
    pages = [];
  }
  const clean = pages
    .map((p) => ({ number: Number(p?.number), text: String(p?.text || '') }))
    .filter((p) => Number.isInteger(p.number) && p.number > 0);

  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { status: 400, body: { ok: false, error: 'مفيش فريق' } };

    let subject = subjectId ? await getSubject({ userId: user.id, teamId: team.id, id: subjectId }) : null;
    if (!subject) {
      if (!subjectName) return { status: 400, body: { ok: false, error: 'المادة ناقصة' } };
      subject = await findOrCreateSubject({ userId: user.id, teamId: team.id, name: subjectName, scope, mode: 'server' });
    }

    const saved = await saveUpload({ userId: user.id, teamId: team.id, subject, file });
    if (saved.error) return { status: 400, body: { ok: false, error: saved.error } };
    if (saved.duplicate) {
      return {
        status: 200,
        body: { ok: true, duplicate: true, subjectId: subject.id, sourceId: saved.source.id, pages: 0 },
      };
    }

    const written = clean.length ? await appendPages({ sourceId: saved.source.id, pages: clean }) : 0;
    const withText = clean.filter((p) => p.text.trim().length >= 40).length;
    const status = !clean.length ? 'uploaded' : withText ? 'extracted' : 'ocr_needed';
    await setSourceStatus({ sourceId: saved.source.id, status, pageCount: clean.length });

    return {
      status: 200,
      body: {
        ok: true,
        duplicate: false,
        subjectId: subject.id,
        sourceId: saved.source.id,
        pages: written,
        pageCount: clean.length,
        status,
      },
    };
  });

  if (!out) return NextResponse.json({ ok: false, error: 'مش داخل' }, { status: 401 });
  return NextResponse.json(out.body, { status: out.status });
}
