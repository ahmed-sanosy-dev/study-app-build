'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { generatePlanForNearestExam, rescheduleRemaining, rescuePlan, setItemDone } from '../../lib/plan.mjs';

export async function generatePlanAction() {
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    return generatePlanForNearestExam({ userId: user.id, teamId: team.id });
  });
  if (!result) redirect('/login');
  revalidatePath('/plan');
  revalidatePath('/exams');
  redirect('/plan' + (result.error ? '?error=' + encodeURIComponent(result.error) : '?saved=plan'));
}

export async function rescheduleAction(formData) {
  const planId = String(formData.get('plan_id') || '');
  const result = await withUser(async (user) => {
    if (!planId) return { error: 'مفيش خطة محددة.' };
    return rescheduleRemaining({ userId: user.id, planId });
  });
  if (!result) redirect('/login');
  revalidatePath('/plan');
  redirect('/plan' + (result.error ? '?error=' + encodeURIComponent(result.error) : '?saved=reschedule'));
}

export async function rescueAction() {
  const result = await withUser(async (user) => {
    const team = await myTeam(user.id);
    if (!team) return { error: 'مفيش فريق للحساب ده.' };
    return rescuePlan({ userId: user.id, teamId: team.id });
  });
  if (!result) redirect('/login');
  revalidatePath('/plan');
  if (result.error) redirect('/plan?error=' + encodeURIComponent(result.error));
  if (result.warning) redirect('/plan?warning=' + encodeURIComponent(result.warning));
  redirect('/plan?saved=rescue');
}

export async function toggleItemAction(formData) {
  const itemId = String(formData.get('item_id') || '');
  const done = String(formData.get('done') || '') === '1';
  await withUser(async (user) => setItemDone({ userId: user.id, itemId, done }));
  revalidatePath('/plan');
  redirect('/plan');
}
