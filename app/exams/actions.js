'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { withUser } from '../../lib/auth.mjs';
import { myTeam, createExam, deleteExam } from '../../lib/repo.mjs';

const NEED_LOGIN = { error: 'لازم تدخل الأول.' };

export async function createExamAction(formData) {
  const subjectId = String(formData.get('subject_id') || '');
  const date = String(formData.get('date') || '');
  const kind = formData.get('kind') === 'practical' ? 'practical' : 'final';
  const label = String(formData.get('label') || '').trim() || null;
  if (!subjectId || !date) redirect('/exams?error=' + encodeURIComponent('اختار المادة والتاريخ'));

  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    const exam = await createExam({ userId: user.id, teamId: team.id, subjectId, kind, date, label });
    return exam ? { ok: true } : { error: 'المادة مش موجودة.' };
  });

  if (!result) redirect('/login');
  revalidatePath('/exams');
  revalidatePath('/plan');
  redirect('/exams' + (result.ok ? '?saved=exam' : '?error=' + encodeURIComponent(result.error)));
}

export async function deleteExamAction(formData) {
  const examId = String(formData.get('exam_id') || '');
  const result = await withUser(async (user) => {
    const row = await deleteExam({ userId: user.id, examId });
    return row ? { ok: true } : { error: 'الامتحان مش موجود.' };
  });
  if (!result) redirect('/login');
  revalidatePath('/exams');
  revalidatePath('/plan');
  redirect('/exams' + (result.ok ? '?deleted=exam' : '?error=' + encodeURIComponent(result.error)));
}
