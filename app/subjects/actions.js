'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { withUser } from '../../lib/auth.mjs';
import { myTeam, createSubject, getSubject, setSubjectMode } from '../../lib/repo.mjs';
import { beginUpload, finishUpload, saveUpload } from '../../lib/upload.mjs';

const NEED_LOGIN = { error: 'لازم تدخل الأول.' };

export async function createSubjectAction(formData) {
  const name = String(formData.get('name') || '').trim();
  const scope = formData.get('scope') === 'private' ? 'private' : 'team';
  const mode = formData.get('mode') === 'mixed' ? 'mixed' : 'server';
  if (!name) redirect('/');

  const subject = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return null;
    return createSubject({ userId: user.id, teamId: team.id, name, scope, mode });
  });

  if (!subject) redirect('/');
  revalidatePath('/');
  redirect('/subjects/' + subject.id);
}

// الخطوة 1 من الرفع: صف مبدئي + رابط رفع موقّع للمتصفح
export async function beginUploadAction({ subjectId, fileName, size, checksum }) {
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    const subject = await getSubject({ userId: user.id, teamId: team.id, id: subjectId });
    if (!subject) return { error: 'المادة مش موجودة.' };
    return beginUpload({ userId: user.id, teamId: team.id, subject, fileName, size, checksum });
  });
  return result || NEED_LOGIN;
}

// الخطوة 2: نتأكد إن الملف وصل ونثبت المسار على الصف
export async function finishUploadAction({ subjectId, sourceId, size }) {
  const result = await withUser(async (user) => finishUpload({ userId: user.id, sourceId, size }));
  revalidatePath('/subjects/' + subjectId);
  return result || NEED_LOGIN;
}

// تبديل وضع المادة بين «سيرفر» و«مختلط»: بيغير عمود واحد، ومفيش أي محتوى بيتحرك.
// التحويل من «محلي» لـ«سيرفر» مش هنا: ده رفع فعلي للملف والنص، وبيتعمل من شاشة
// المادة المحلية (lib/local/server-sync.mjs) عشان الملف نفسه على الجهاز.
export async function setSubjectModeAction({ subjectId, mode }) {
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    const subject = await setSubjectMode({ userId: user.id, teamId: team.id, subjectId, mode });
    if (!subject) return { error: 'المادة مش موجودة.' };
    return { ok: true, mode: subject.mode };
  });
  revalidatePath('/subjects/' + subjectId);
  revalidatePath('/library');
  return result || { error: 'لازم تدخل الأول.' };
}

// مسار قديم: الرفع كله من السيرفر (مسار التطوير والاختبارات)
export async function uploadSourceAction(formData) {
  const subjectId = String(formData.get('subject_id') || '');
  const file = formData.get('file');
  if (!file || typeof file === 'string' || file.size === 0) {
    redirect('/subjects/' + subjectId + '?error=' + encodeURIComponent('اختار ملف الأول'));
  }
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'no-team' };
    const subject = await getSubject({ userId: user.id, teamId: team.id, id: subjectId });
    if (!subject) return { error: 'no-subject' };
    return saveUpload({ userId: user.id, teamId: team.id, subject, file });
  });
  if (!result || result.error) redirect('/');
  revalidatePath('/subjects/' + subjectId);
  redirect('/subjects/' + subjectId + (result.duplicate ? '?duplicate=1' : '?uploaded=1'));
}
