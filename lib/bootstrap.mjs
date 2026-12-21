// تهيئة الحساب: صف بروفايل + أول فريق.
// منفصلة عن auth.mjs عشان تقدر تتجرب من غير سياق طلب Next.
// idempotent: لو البروفايل والفريق موجودين مش بتعمل حاجة، ومفيش فريق تاني أبدًا.
import { asUser, query } from './db.mjs';

export async function bootstrapUser({ userId, fullName, email }) {
  if (!userId) return false;
  return asUser(userId, async () => {
    await query(
      'insert into profiles (id, full_name) values ($1, $2) on conflict (id) do update set full_name = coalesce(profiles.full_name, excluded.full_name)',
      [userId, fullName || null]
    );
    await query('select ensure_team($1) as id', [fullName || email || 'فريقي']);
    return true;
  });
}

// بتتنادى في كل تحميل صفحة محمية: لو الحساب ناقصه بروفايل أو فريق بتكمله
export async function ensureBootstrapped(user) {
  const rows = await query(
    'select (select count(*)::int from profiles where id = auth.uid()) as has_profile, (select count(*)::int from team_members where user_id = auth.uid()) as has_team'
  );
  const row = rows[0] || { has_profile: 0, has_team: 0 };
  if (row.has_profile > 0 && row.has_team > 0) return false;
  await query('insert into profiles (id, full_name) values ($1, $2) on conflict (id) do nothing', [
    user.id,
    user.fullName || null,
  ]);
  await query('select ensure_team($1) as id', [user.fullName || user.email || 'فريقي']);
  return true;
}
