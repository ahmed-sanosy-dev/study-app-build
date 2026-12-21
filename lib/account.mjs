// حساب الضيف وحذف الحساب.
// الحذف بيتمسح من البروفايل، والباقي بيمشي معاه بالـon delete cascade
// (14 جدول)، والجدولين اللي بيعملوا set null بيفضلوا موجودين من غير صاحب.
import { query, systemQuery } from './db.mjs';
import { clearSession } from './session.mjs';
import { supabaseConfigured, supabaseServer } from './supabase/server.mjs';

const GUEST_DAYS = 7;

// اللي بيتمسح بالظبط، عشان الشاشة تقوله للطالب قبل ما يدوس.
export async function accountInventory({ userId }) {
  const rows = await query(
    `select
       (select count(*)::int from sources where owner_id = $1::uuid) as lectures,
       (select count(*)::int from sources where owner_id = $1::uuid and scope = 'team') as shared_lectures,
       (select count(*)::int from subjects where team_id in (select team_id from team_members where user_id = $1::uuid)) as subjects,
       (select count(*)::int from chat_messages where session_id in (select id from chat_sessions where owner_id = $1::uuid)) as messages`,
    [userId]
  );
  return rows[0] || { lectures: 0, shared_lectures: 0, subjects: 0, messages: 0 };
}

export async function deleteAccount({ userId }) {
  if (!userId) return { ok: false, reason: 'no-user' };
  const before = await query(
    `select
       (select count(*)::int from sources where owner_id = $1::uuid) as lectures,
       (select count(*)::int from sources where owner_id = $1::uuid and scope = 'team') as shared_lectures,
       (select count(*)::int from subjects where team_id in (select team_id from team_members where user_id = $1::uuid)) as subjects,
       (select count(*)::int from chat_messages where session_id in (select id from chat_sessions where owner_id = $1::uuid)) as messages`,
    [userId]
  ).then((r) => r[0]).catch(() => ({ lectures: 0, shared_lectures: 0, subjects: 0, messages: 0 }));
  const counts = {};

  // الحذف بيتنفذ بصلاحيات النظام: سياسات RLS بتسمح للمستخدم يشوف صفه،
  // ومش مضمون إنها تسمح له يمسحه، فبنمسح من فوق وبنعدّ اللي اتمسح فعلًا.
  const del = async (label, text, params = [userId]) => {
    try {
      const rows = await query(text, params);
      counts[label] = rows.length;
      return rows.length;
    } catch (err) {
      counts[label] = 'error: ' + String(err.message || err);
      return -1;
    }
  };

  await del('tombstone', 'insert into deleted_accounts (id) values ($1::uuid) on conflict (id) do nothing returning id');
  await del('team_members', 'delete from team_members where user_id = $1::uuid returning user_id');
  await del('profiles', 'delete from profiles where id = $1::uuid returning id');
  await del('local_users', 'delete from local_users where id = $1::uuid returning id');

  // Supabase: الحساب نفسه لازم يتمسح من الـauth، وده محتاج مفتاح الخدمة.
  let authDeleted = null;
  if (supabaseConfigured()) {
    const supabase = await supabaseServer();
    if (typeof supabase.auth?.admin?.deleteUser === 'function') {
      const { error } = await supabase.auth.admin.deleteUser(userId);
      authDeleted = error ? String(error.message || error) : true;
    } else {
      authDeleted = 'needs-service-key';
    }
  }

  await clearSession();
  const ok = counts.profiles === 1;
  return { ok, before, counts, authDeleted };
}

// ضيف جديد: بروفايل بعلامة ضيف ومدة محددة، وبيمسح نفسه بعدها.
export async function createGuestProfile({ userId, fullName = 'ضيف' }) {
  const expires = new Date(Date.now() + GUEST_DAYS * 24 * 60 * 60 * 1000);
  await systemQuery(
    `insert into profiles (id, full_name, is_guest, guest_expires_at)
     values ($1::uuid, $2, true, $3)
     on conflict (id) do update set is_guest = true, guest_expires_at = excluded.guest_expires_at`,
    [userId, fullName, expires.toISOString()]
  );
  return { expiresAt: expires };
}

export async function purgeExpiredGuests() {
  const rows = await systemQuery(
    `delete from profiles
      where is_guest = true and guest_expires_at is not null and guest_expires_at < now()
      returning id`
  ).catch(() => []);
  const ids = (rows || []).map((r) => r.id);
  for (const id of ids) {
    await systemQuery('delete from local_users where id = $1::uuid', [id]).catch(() => {});
  }
  return ids.length;
}

export async function guestInfo({ userId }) {
  const rows = await query(
    `select is_guest, guest_expires_at from profiles where id = $1::uuid`,
    [userId]
  );
  return rows[0] || null;
}
