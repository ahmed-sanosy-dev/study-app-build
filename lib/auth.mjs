// مزوّد الهوية: Supabase Auth لو الإعدادات موجودة، وإلا مزوّد محلي للتطوير.
// كل التطبيق بيتعامل مع الدوال دي بس، فالتحويل بينهم إعدادات مش إعادة كتابة.
import { supabaseConfigured, supabaseServer } from './supabase/server.mjs';
import { verifyLogin, createUser } from './users.mjs';
import { setSession, clearSession, currentUserId } from './session.mjs';
import { asUser } from './db.mjs';
import { bootstrapUser, ensureBootstrapped } from './bootstrap.mjs';

export { bootstrapUser, ensureBootstrapped };

export function authMode() {
  return supabaseConfigured() ? 'supabase' : 'local';
}

export async function getUser() {
  if (!supabaseConfigured()) {
    const id = await currentUserId();
    return id ? { id, email: null, fullName: null, mode: 'local' } : null;
  }
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data || !data.user) return null;
  return {
    id: data.user.id,
    email: data.user.email || null,
    fullName: data.user.user_metadata?.full_name || null,
    mode: 'supabase',
  };
}

// بينفذ شغل المكتبة بصلاحيات المستخدم الحالي، فـRLS هي اللي بتحكم.
// وبيتأكد الأول إن الحساب متأسس (بروفايل + فريق)، لأن تأكيد البريد بيأجل التهيئة
// لحد أول دخول حقيقي. الدالة idempotent: مفيش فريق تاني لو موجود.
export async function withUser(fn) {
  const user = await getUser();
  if (!user) return null;
  return asUser(user.id, async () => {
    await ensureBootstrapped(user);
    return fn(user);
  });
}

export async function signIn({ email, password }) {
  if (!supabaseConfigured()) {
    const userId = await verifyLogin({ email, password });
    if (!userId) return { error: 'الإيميل أو كلمة السر غلط' };
    await setSession(userId);
    await bootstrapUser({ userId });
    return { ok: true };
  }

  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: 'الإيميل أو كلمة السر غلط' };

  const authUser = data?.user;
  if (!authUser?.id) return { ok: true };
  // لو الإيميل اتأكد بعد التسجيل، أول دخول هو أول فرصة لإنشاء البروفايل والفريق
  await bootstrapUser({
    userId: authUser.id,
    fullName: authUser.user_metadata?.full_name || null,
    email: authUser.email || email,
  });
  return { ok: true };
}

export async function signUp({ email, password, fullName }) {
  if (!supabaseConfigured()) {
    let userId;
    try {
      userId = await createUser({ email, password, fullName });
    } catch (err) {
      return { error: /duplicate|unique/i.test(err.message) ? 'الإيميل ده مستخدم' : err.message };
    }
    await bootstrapUser({ userId, fullName, email });
    await setSession(userId);
    return { ok: true };
  }

  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName || null } },
  });
  if (error) return { error: error.message };
  // مع تفعيل تأكيد البريد مفيش جلسة هنا، فالحساب بيتأسس أول ما يدخل بعد التأكيد
  if (!data.session) return { needsConfirm: true };
  await bootstrapUser({ userId: data.user.id, fullName, email });
  return { ok: true };
}

export async function signOutUser() {
  if (supabaseConfigured()) {
    const supabase = await supabaseServer();
    await supabase.auth.signOut();
  }
  await clearSession();
  return { ok: true };
}
