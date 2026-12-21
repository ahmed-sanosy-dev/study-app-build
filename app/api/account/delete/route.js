import { NextResponse } from 'next/server';
import { getUser } from '../../../../lib/auth.mjs';
import { deleteAccount } from '../../../../lib/account.mjs';

export const runtime = 'nodejs';

export async function POST(request) {
  const form = await request.formData();
  const typed = String(form.get('confirm') || '').trim();
  if (typed !== 'احذف حسابي') {
    return new NextResponse(null, { status: 303, headers: { location: '/settings?delete=confirm' } });
  }
  // مش جوه معاملة المستخدم: الحذف بيتنفذ بصلاحيات النظام على اتصال مستقل،
  // عشان مايتقفلش بين سياسات RLS.
  const user = await getUser();
  if (!user) {
    return new NextResponse(null, { status: 303, headers: { location: '/login' } });
  }
  const done = await deleteAccount({ userId: user.id });
  console.log('account-delete', JSON.stringify(done));
  if (!done || !done.ok) {
    return new NextResponse(null, { status: 303, headers: { location: '/settings?delete=failed' } });
  }
  return new NextResponse(null, { status: 303, headers: { location: '/login?deleted=1' } });
}
