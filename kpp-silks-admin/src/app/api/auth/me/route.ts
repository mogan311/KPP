import { NextResponse } from 'next/server';
import { getActiveAdminMember, getAuthenticatedUser } from '@/lib/auth';
import { ROLE_PERMISSIONS } from '@/lib/constants';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null, adminMember: null, customer: null });
  }

  const adminMember = await getActiveAdminMember(user.id);
  const adminDb = createServiceRoleClient();
  const { data: customer } = await adminDb
    .from('kpp_customers')
    .select('id, email, full_name, phone, gstin, created_at')
    .eq('id', user.id)
    .maybeSingle();

  const permissions = adminMember
    ? Array.from(
        new Set([
          ...(ROLE_PERMISSIONS[adminMember.role] ?? []),
          ...(adminMember.permissions_override ?? [])
        ])
      )
    : [];

  return NextResponse.json({
    authenticated: true,
    user: { id: user.id, email: user.email },
    adminMember: adminMember ? { ...adminMember, permissions } : null,
    customer: customer ?? null
  });
}
