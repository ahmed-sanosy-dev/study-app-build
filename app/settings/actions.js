'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { withUser } from '../../lib/auth.mjs';
import { query } from '../../lib/db.mjs';

export async function setLibraryModeAction(formData) {
  const mode = formData.get('mode') === 'private' ? 'private' : 'team';
  await withUser(async (user) => {
    await query('update profiles set library_mode = $1 where id = $2', [mode, user.id]);
  });
  revalidatePath('/settings');
  redirect('/settings?saved=mode');
}

export async function setProfileNameAction(formData) {
  const name = String(formData.get('full_name') || '').trim().slice(0, 80);
  await withUser(async (user) => {
    await query('update profiles set full_name = $1 where id = $2', [name || null, user.id]);
  });
  revalidatePath('/settings');
  redirect('/settings?saved=name');
}

