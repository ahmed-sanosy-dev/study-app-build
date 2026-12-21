// عميل Supabase للسيرفر: بيقرا ويكتب جلسة الدخول في كوكيز Next.
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

export function supabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export async function supabaseServer() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return jar.getAll();
      },
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // في مكوّن سيرفر مش مسموح يكتب كوكيز؛ الـmiddleware بيجدد الجلسة بدل كده
        }
      },
    },
  });
}
