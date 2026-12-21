'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { ensureSession, askBook, askAssistant, saveMessage, resolveScope, askBookScope } from '../../lib/chat.mjs';

const FAIL_TEXT = 'الرد مش وصل. المشكلة في الاتصال بالموديل مش في المحاضرة — جرّب تاني بعد شوية.';
const NO_KEY_TEXT = 'مفيش مفتاح موديل على الجهاز ده. ضيف مفتاحك من الإعدادات (بيتحفظ على جهازك) وجرّب تاني.';

export async function sendBookMessageAction(formData) {
  const sourceId = String(formData.get('source_id') || '');
  const question = String(formData.get('question') || '').trim();
  if (!sourceId || !question) redirect('/chat?error=' + encodeURIComponent('اختار محاضرة واكتب سؤالك'));

  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    const sessionId = await ensureSession({ userId: user.id, teamId: team.id, sourceId, kind: 'book' });
    await saveMessage({ sessionId, role: 'user', text: question });
    const answer = await askBook({ sourceId, question, ownerId: user.id });
    if (!answer.ok) {
      await saveMessage({ sessionId, role: 'assistant', text: FAIL_TEXT, found: null });
      return { error: FAIL_TEXT };
    }
    await saveMessage({ sessionId, role: 'assistant', text: answer.text, pages: answer.pages, found: answer.found });
    return { ok: true };
  });

  if (!result) redirect('/login');
  revalidatePath('/chat');
  const params = new URLSearchParams({ source: sourceId });
  if (result.error) params.set('error', result.error);
  redirect('/chat?' + params.toString());
}

export async function sendAssistantMessageAction(formData) {
  const question = String(formData.get('question') || '').trim();
  if (!question) redirect('/chat?error=' + encodeURIComponent('اكتب سؤالك'));

  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    const sessionId = await ensureSession({ userId: user.id, teamId: team.id, sourceId: null, kind: 'assistant' });
    await saveMessage({ sessionId, role: 'user', text: question });
    const answer = await askAssistant({ question, ownerId: user.id });
    if (!answer.ok) {
      await saveMessage({ sessionId, role: 'assistant', text: FAIL_TEXT });
      return { error: FAIL_TEXT };
    }
    await saveMessage({ sessionId, role: 'assistant', text: answer.text });
    return { ok: true };
  });

  if (!result) redirect('/login');
  revalidatePath('/chat');
  redirect('/chat' + (result.error ? '?error=' + encodeURIComponent(result.error) : '?assistant=1'));
}

// سؤال على نطاق أوسع من محاضرة: مادة كاملة أو المكتبة كلها.
// الرد بيتخزن مع مراجعه (محاضرة + صفحة)، والمراجع دي جاية من المقاطع اللي اتبعتت للموديل بس.
export async function sendScopeMessageAction(formData) {
  const question = String(formData.get('question') || '').trim();
  const sourceId = String(formData.get('source_id') || '') || null;
  const subjectId = String(formData.get('subject_id') || '') || null;
  // المفتاح جاي من المتصفح مع كل طلب؛ مش بيتخزن على السيرفر.
  const rawKey = String(formData.get('model_key') || '').trim();
  const provider = String(formData.get('model_provider') || 'gemini') === 'groq' ? 'groq' : 'gemini';
  const keys = rawKey ? { [provider]: rawKey } : undefined;
  if (!question) redirect('/chat?error=' + encodeURIComponent('اكتب سؤالك'));

  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    const sourceIds = await resolveScope({ userId: user.id, teamId: team.id, subjectId, sourceId });
    if (!sourceIds.length) return { error: 'مفيش محاضرات في النطاق ده لسه.' };
    const sessionId = await ensureSession({ userId: user.id, teamId: team.id, sourceId, kind: 'book' });
    await saveMessage({ sessionId, role: 'user', text: question });
    const answer = await askBookScope({ sourceIds, question, ownerId: user.id, keys });
    if (!answer.ok) {
      const text = answer.reason === 'no-key' ? NO_KEY_TEXT : FAIL_TEXT;
      await saveMessage({ sessionId, role: 'assistant', text, found: null });
      return { error: text, sourceId, subjectId };
    }
    await saveMessage({
      sessionId,
      role: 'assistant',
      text: answer.text,
      pages: answer.pages,
      found: answer.found,
      citations: answer.citations,
    });
    return { ok: true, sourceId, subjectId };
  });

  if (!result) redirect('/login');
  revalidatePath('/chat');
  const params = new URLSearchParams();
  if (result.sourceId) params.set('source', result.sourceId);
  if (result.subjectId) params.set('subject', result.subjectId);
  if (result.error) params.set('error', result.error);
  redirect('/chat' + (params.toString() ? '?' + params.toString() : ''));
}
