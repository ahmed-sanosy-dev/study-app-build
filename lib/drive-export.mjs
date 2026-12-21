// تصدير المحاضرة كـ Google Doc: بنجمع اللي عندنا فعلًا (ملخص، كروت، أسئلة)
// في مستند واحد ونبعته لدرايف. من غير موديل — المحتوى موجود.
import fs from 'node:fs/promises';
import path from 'node:path';
import { query } from './db.mjs';
import { driveMode } from './drive-api.mjs';
import { driveConfig } from './drive.mjs';

// المستندات المصدَّرة بتتحفظ بره فولدرات العرض، عشان متبقاش فولدر فاضي في القايمة.
const FAKE_DIR = process.env.DRIVE_EXPORT_DIR || path.join(process.cwd(), '.drive-exports');

async function accessToken({ userId }) {
  const rows = await query(
    `select access_token from drive_credentials where owner_id = $1::uuid limit 1`,
    [userId],
  );
  return rows[0]?.access_token || null;
}

export async function buildLectureDoc({ sourceId, userId }) {
  const sources = await query(
    `select s.id, s.title, s.page_count from sources s where s.id = $1::uuid and s.owner_id = $2::uuid`,
    [sourceId, userId],
  );
  const source = sources[0];
  if (!source) return null;

  const cards = await query(
    `select f.front, f.back from flashcards f join artifacts a on a.id = f.artifact_id
      where a.source_id = $1::uuid order by f.page_number limit 50`,
    [sourceId],
  );
  const questions = await query(
    `select q.prompt, q.answer from quiz_questions q join artifacts a on a.id = q.artifact_id
      where a.source_id = $1::uuid order by q.page_number limit 50`,
    [sourceId],
  );

  const lines = [`# ${source.title}`, '', `عدد الصفحات: ${source.page_count}`, ''];
  if (cards.length) {
    lines.push('## كروت المراجعة', '');
    for (const card of cards) lines.push(`- **${card.front}** — ${card.back}`);
    lines.push('');
  }
  if (questions.length) {
    lines.push('## أسئلة', '');
    questions.forEach((q, i) => {
      lines.push(`### ${i + 1}. ${q.prompt}`, `الإجابة: ${q.answer || 'مش متسجلة'}`, '');
    });
    lines.push('');
  }
  if (!cards.length && !questions.length) {
    lines.push('المحاضرة لسه من غير كروت ولا أسئلة — ولّدهم من التطبيق وبعدين صدّرها.');
  }
  return { source, text: lines.join('\n') };
}

export async function exportLectureDoc({ sourceId, userId }) {
  const built = await buildLectureDoc({ sourceId, userId });
  if (!built) return { ok: false, error: 'المحاضرة مش موجودة' };

  const mode = driveMode();
  const name = `${built.source.title} — ملخص`;

  if (mode === 'off') return { ok: false, code: 'no-drive', error: 'درايف مش متوصل' };

  if (mode === 'fake') {
    await fs.mkdir(FAKE_DIR, { recursive: true });
    const target = path.join(FAKE_DIR, `${name}.md`);
    await fs.writeFile(target, built.text, 'utf8');
    return { ok: true, mode, name, link: '/drive/doc?name=' + encodeURIComponent(name) };
  }

  const token = await accessToken({ userId });
  if (!token) return { ok: false, code: 'no-drive', error: 'درايف مش متوصل' };

  const boundary = 'studyapp' + Date.now();
  const metadata = JSON.stringify({ name, mimeType: 'application/vnd.google-apps.document' });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: text/markdown; charset=UTF-8\r\n\r\n${built.text}\r\n` +
    `--${boundary}--`;

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/related; boundary=${boundary}` },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!json.id) return { ok: false, error: 'جوجل رفض إنشاء المستند' };
  return { ok: true, mode, name, id: json.id, link: json.webViewLink || null };
}
