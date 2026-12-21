// مسار تطوير بس: بيرفع ملف بنفس منطق الشاشة، عشان نقدر نثبت إن الملف وصل التخزين.
import { NextResponse } from 'next/server';
import { withUser } from '../../../lib/auth.mjs';
import { myTeam, getSubject } from '../../../lib/repo.mjs';
import { saveUpload } from '../../../lib/upload.mjs';

export async function POST(request) {
  if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'مقفول' }, { status: 404 });
  const form = await request.formData();
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'no-team' };
    const subject = await getSubject({ userId: user.id, teamId: team.id, id: String(form.get('subject_id') || '') });
    if (!subject) return { error: 'no-subject' };
    const file = form.get('file');
    if (!file || typeof file === 'string') return { error: 'no-file' };
    return saveUpload({ userId: user.id, teamId: team.id, subject, file });
  });
  if (!result) return NextResponse.json({ error: 'مش داخل' }, { status: 401 });
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({
    ok: true,
    duplicate: result.duplicate,
    sourceId: result.source.id,
    storagePath: result.source.storage_path || result.objectPath,
  });
}
