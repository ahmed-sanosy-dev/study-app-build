'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { withUser } from '../../lib/auth.mjs';
import { myTeam, getSource, moveSource, copySource, deleteSource } from '../../lib/repo.mjs';
import { keysFromEnv } from '../../lib/models/chain.mjs';
import { deleteObject } from '../../lib/storage.mjs';

// استخراج النص: بيتنادى من زرار في شاشة المحاضرة، ومن الرفع بعد ما الملف يوصل التخزين
export async function extractSourceAction({ sourceId }) {
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { ok: false, error: 'مفيش فريق للحساب ده.' };
    const source = await getSource({ userId: user.id, teamId: team.id, id: sourceId });
    if (!source) return { ok: false, error: 'المحاضرة مش موجودة.' };
    // تحميل متأخر: pdfjs/mupdf وتيرسريكت بيسحبوا WASM وقت الاستيراد،
    // وده بيعلّق رندر الصفحة لو اتحمّلوا مع الموديول.
    const { extractSource } = await import('../../lib/extract.mjs');
    return extractSource({ sourceId: source.id });
  });
  revalidatePath('/sources/' + sourceId);
  revalidatePath('/library');
  return result || { ok: false, error: 'لازم تدخل الأول.' };
}

// قراءة الصفحات الممسوحة: كل دفعة في معاملة لوحدها، عشان أي تعليق أو فشل ما يقفلش
// باقي الداتابيز، وأي صفحة اتقرت بتتحفظ قبل الدفعة اللي بعدها. المؤشر محفوظ،
// فإعادة الضغط بتكمّل من أول صفحة ناقصة. ولو وقفنا، الشاشة بتقول «وقفت، دوس تاني».
export async function ocrFormAction(formData) {
  const sourceId = String(formData.get('source_id') || '');
  const deadline = Date.now() + 40000;
  let stopped = false;

  for (let i = 0; i < 40; i++) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    const out = await withUser(async (user) => {
      const team = await myTeam(user.id);
      if (!team) return { ok: false, code: 'no-team' };
      const source = await getSource({ userId: user.id, teamId: team.id, id: sourceId });
      if (!source) return { ok: false, code: 'missing' };
      const { runOcrChunk } = await import('../../lib/ocr-run.mjs');
      return runOcrChunk({ sourceId: source.id, chunk: 3, deadlineMs: Math.min(left, 20000) });
    });
    if (!out || !out.ok) {
      stopped = true;
      break;
    }
    if (out.done) break;
  }

  revalidatePath('/sources/' + sourceId);
  revalidatePath('/library');
  redirect('/sources/' + sourceId + (stopped ? '?ocr=stopped' : ''));
}

export async function extractFormAction(formData) {
  const sourceId = String(formData.get('source_id') || '');
  await extractSourceAction({ sourceId });
  redirect('/sources/' + sourceId);
}

export async function moveSourceAction(formData) {
  const sourceId = String(formData.get('source_id') || '');
  const scope = String(formData.get('scope') || 'private');
  await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return null;
    return moveSource({ userId: user.id, sourceId, scope });
  });
  revalidatePath('/sources/' + sourceId);
  revalidatePath('/library');
  redirect('/sources/' + sourceId);
}

export async function copySourceAction(formData) {
  const sourceId = String(formData.get('source_id') || '');
  const scope = String(formData.get('scope') || 'private');
  const copy = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return null;
    return copySource({ userId: user.id, teamId: team.id, sourceId, scope });
  });
  revalidatePath('/library');
  if (!copy) redirect('/library');
  redirect('/sources/' + copy.id);
}

export async function deleteSourceAction(formData) {
  const sourceId = String(formData.get('source_id') || '');
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق' };
    return deleteSource({ userId: user.id, teamId: team.id, sourceId });
  });
  if (result?.orphanFile) await deleteObject(result.orphanFile);
  revalidatePath('/library');
  redirect('/library');
}

// التمريرة التانية للقراءة: الصفحات اللي ثقتها واطية بس. بتشتغل على دفعات،
// وكل ضغطة بتقرا اللي بعدها، واللي خلص محفوظ.
export async function secondPassFormAction(formData) {
  const sourceId = String(formData.get('source_id') || '');
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { ok: false, code: 'no-team' };
    const source = await getSource({ userId: user.id, teamId: team.id, id: sourceId });
    if (!source) return { ok: false, code: 'missing' };
    const { runOcrSecondPass } = await import('../../lib/ocr-run.mjs');
    return runOcrSecondPass({ sourceId: source.id, chunk: 3, keys: keysFromEnv() });
  });
  if (result === null) redirect('/login');
  redirect('/sources/' + sourceId + (result?.paused ? '?second=quota' : '?second=done'));
}
