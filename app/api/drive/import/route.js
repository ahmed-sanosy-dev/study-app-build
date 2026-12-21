import { NextResponse } from 'next/server';
import { withUser } from '../../../../lib/auth.mjs';
import { myTeam } from '../../../../lib/repo.mjs';
import { query } from '../../../../lib/db.mjs';
import { listPdfs, downloadPdf } from '../../../../lib/drive-api.mjs';
import { saveUpload } from '../../../../lib/upload.mjs';
import { extractSource } from '../../../../lib/extract.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// استيراد فولدر درايف: بننزّل كل PDF فيه ونمشيه على نفس مسار الرفع (تحقق + استخراج).
export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const folderId = String(body.folderId || '');
  if (!folderId) return NextResponse.json({ ok: false, error: 'الفولدر مش محدد' }, { status: 400 });

  const out = await withUser(async (user) => {
    const team = await myTeam(user.id);
    const subjects = await query(
      `select id, name from subjects where team_id = $1 and (scope = 'team' or owner_id = $2) order by created_at asc limit 1`,
      [team.id, user.id],
    );
    const subject = subjects[0];
    if (!subject) return { status: 400, body: { ok: false, error: 'مفيش مادة تستقبل المحاضرات' } };

    const listed = await listPdfs({ userId: user.id, folderId });
    if (!listed.files.length) return { status: 200, body: { ok: true, imported: 0, skipped: 0, failed: 0 } };

    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const errors = [];
    for (const file of listed.files) {
      try {
        const bytes = await downloadPdf({ userId: user.id, fileId: file.id });
        const upload = new File([bytes], file.name, { type: 'application/pdf' });
        const saved = await saveUpload({ userId: user.id, teamId: team.id, subject, file: upload });
        if (saved?.duplicate) {
          skipped += 1;
          continue;
        }
        if (saved?.error) {
          failed += 1;
          errors.push({ name: file.name, error: saved.error });
          continue;
        }
        imported += 1;
        if (saved?.source?.id) {
          try {
            await extractSource({ sourceId: saved.source.id });
          } catch {
            /* حالة الاستخراج بتتسجل على المحاضرة نفسها */
          }
        }
      } catch (err) {
        failed += 1;
        errors.push({ name: file.name, error: String(err.message || err).slice(0, 120) });
      }
    }
    return { status: 200, body: { ok: true, imported, skipped, failed, errors } };
  });

  return NextResponse.json(out.body, { status: out.status });
}
