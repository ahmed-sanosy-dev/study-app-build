// الرفع للسيرفر: تبديل مادة من محلي لسيرفر، أو نشر محاضرة محلية في المكتبة المشتركة.
// الاتنين نفس الرفع: الملف + النص اللي اتقرا على الجهاز، مرة واحدة. بعدها المحاضرة
// بقت محاضرة سيرفر عادية، فالمكتبة المحلية بتتشال عشان مايبقاش فيه نسختين.
import { getLocalSubject, getLocalSource, listLocalSources, getLocalPages, deleteLocalSource, deleteLocalSubject } from './db.mjs';
import { readPdf, deletePdf } from './opfs.mjs';

async function uploadOne({ source, subjectId, subjectName, scope }) {
  const blob = await readPdf(source.id);
  if (!blob) return { ok: false, sourceId: source.id, error: 'ملف المحاضرة مش موجود على الجهاز' };
  const pages = await getLocalPages(source.id);
  const form = new FormData();
  form.set('file', new File([blob], source.title + '.pdf', { type: 'application/pdf' }));
  form.set('pages', JSON.stringify(pages.map((row) => ({ number: row.number, text: row.text }))));
  form.set('scope', scope);
  if (subjectId) form.set('subjectId', subjectId);
  if (subjectName) form.set('subjectName', subjectName);

  const res = await fetch('/api/local/import', { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    return { ok: false, sourceId: source.id, error: data.error || 'الرفع فشل (' + res.status + ')' };
  }
  return { ok: true, sourceId: source.id, serverSourceId: data.sourceId, subjectId: data.subjectId, duplicate: !!data.duplicate };
}

async function ensureServerSubject({ name, scope }) {
  const res = await fetch('/api/local/subject', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, scope }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'تجهيز المادة على السيرفر فشل');
  return data;
}

// مادة كاملة: بندوّر/بنعمل المادة على السيرفر، بنرفع كل محاضرة، وبعدها بنمسح المحلي.
// لو محاضرة فشلت، الباقي بيتوقف والمحلي بيفضل زي ما هو عشان الضغط التاني يكمّل.
export async function switchSubjectToServer({ subjectId, onProgress = () => {} }) {
  const subject = await getLocalSubject(subjectId);
  if (!subject) return { ok: false, error: 'المادة المحلية مش موجودة.' };
  const sources = await listLocalSources(subjectId);
  if (!sources.length) return { ok: false, error: 'المادة مفيهاش محاضرات ترفع.' };

  const server = await ensureServerSubject({ name: subject.name, scope: subject.scope });
  const done = [];
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i];
    onProgress({ stage: 'upload', index: i + 1, total: sources.length, title: source.title });
    const out = await uploadOne({ source, subjectId: server.subjectId, subjectName: subject.name, scope: subject.scope });
    if (!out.ok) {
      return { ok: false, error: out.error, uploaded: done, subjectId: server.subjectId };
    }
    done.push(out);
    await deleteLocalSource(source.id);
    await deletePdf(source.id);
  }
  await deleteLocalSubject(subjectId);
  return { ok: true, subjectId: server.subjectId, uploaded: done, created: server.created };
}

// محاضرة واحدة: نشرها في المكتبة المشتركة، أو رفعها لمادة سيرفر موجودة.
export async function publishLocalSource({ sourceId, subjectId = null, subjectName, scope = 'team' }) {
  const source = await getLocalSource(sourceId);
  if (!source) return { ok: false, error: 'المحاضرة مش موجودة محليًا.' };
  const out = await uploadOne({ source, subjectId, subjectName, scope });
  if (!out.ok) return out;
  await deleteLocalSource(sourceId);
  await deletePdf(sourceId);
  return out;
}
