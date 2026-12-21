'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { withUser } from '../../lib/auth.mjs';
import { createApiKey, revokeApiKey } from '../../lib/api-keys.mjs';

export async function createKeyAction(formData) {
  const name = String(formData.get('name') || '').trim() || 'مفتاحي';
  const result = await withUser(async (user) => createApiKey({ userId: user.id, name }));
  if (!result) redirect('/login');
  const jar = await cookies();
  jar.set('new_api_key', result.raw, { httpOnly: true, sameSite: 'lax', maxAge: 60, path: '/api-docs' });
  revalidatePath('/api-docs');
  redirect('/api-docs?created=1');
}

export async function revokeKeyAction(formData) {
  const keyId = String(formData.get('key_id') || '');
  await withUser(async (user) => revokeApiKey({ userId: user.id, keyId }));
  revalidatePath('/api-docs');
  redirect('/api-docs?revoked=1');
}
