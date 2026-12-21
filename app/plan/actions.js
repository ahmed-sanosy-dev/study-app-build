'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { withUser } from '../../lib/auth.mjs';
import { myTeam } from '../../lib/repo.mjs';
import { generatePlanForNearestExam } from '../../lib/plan.mjs';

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
