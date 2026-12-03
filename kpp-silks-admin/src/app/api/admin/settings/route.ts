import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const businessSchema = z.object({
  action: z.literal('update_business'),
  legal_name: z.string().min(2).max(160),
  trade_name: z.string().min(2).max(120),
  address_line1: z.string().min(2).max(200),
  address_line2: z.string().max(200).optional().nullable(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  state_code: z.string().min(1).max(4),
  pincode: z.string().min(4).max(12),
  gstin: z.string().min(15).max(15),
  pan: z.string().max(12).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  website: z.string().max(120).optional().nullable(),
  wastage_tolerance_pct: z.number().min(0).max(50),
  is_verified_for_production: z.boolean()
});

const adminMemberSchema = z.object({
  action: z.literal('upsert_member'),
  email: z.string().email(),
  user_id: z.string().uuid().optional().nullable(),
  full_name: z.string().max(120).optional().nullable(),
  role: z.enum([
    'owner',
    'administrator',
    'inventory_manager',
    'production_manager',
    'billing_staff',
    'accountant',
    'read_only'
  ]),
  is_active: z.boolean().default(true)
});

export async function GET() {
  const auth = await requireAdminPermission('dashboard:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: business }, { data: members }, { data: auditLogs }, { data: roles }] =
    await Promise.all([
      db.from('kpp_business_settings').select('*').eq('id', 'default').maybeSingle(),
      db
        .from('kpp_admin_members')
        .select('id, user_id, email, full_name, role, is_active, created_at')
        .order('created_at', { ascending: true }),
      db
        .from('kpp_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150),
      db.from('kpp_role_definitions').select('*').order('role_key', { ascending: true })
    ]);

  return NextResponse.json({
    business: business ?? null,
    members: members ?? [],
    auditLogs: auditLogs ?? [],
    roles: roles ?? []
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = createServiceRoleClient();

  if (body?.action === 'update_business') {
    const auth = await requireAdminPermission('settings:write');
    if (!auth.ok) return auth.response;

    const parsed = businessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid business settings' }, { status: 400 });
    }

    const { action: _a, ...d } = parsed.data;
    const { data: before } = await db
      .from('kpp_business_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    const { data: updated, error } = await db
      .from('kpp_business_settings')
      .upsert(
        {
          id: 'default',
          ...d,
          email: d.email || null,
          verified_by: d.is_verified_for_production ? auth.user.id : null,
          verified_at: d.is_verified_for_production ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
          updated_by: auth.user.id
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'settings.business_updated',
      entityType: 'business_settings',
      entityId: 'default',
      beforeData: before,
      afterData: updated
    });

    return NextResponse.json({ business: updated });
  }

  if (body?.action === 'upsert_member') {
    // Only owners can grant or modify admin roles
    const auth = await requireAdminPermission('*');
    if (!auth.ok) return auth.response;

    const parsed = adminMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid admin member payload' }, { status: 400 });
    }

    const d = parsed.data;
    let targetUserId = d.user_id ?? null;

    if (!targetUserId) {
      // Look up kpp_users by email in Neon
      const { data: matched } = await db
        .from('kpp_users')
        .select('id, email')
        .eq('email', d.email.toLowerCase())
        .maybeSingle();
      if (!matched) {
        return NextResponse.json(
          { error: `No user account exists with email "${d.email}". The user must sign up first.` },
          { status: 404 }
        );
      }
      targetUserId = matched.id;
    }

    const { data: saved, error } = await db
      .from('kpp_admin_members')
      .upsert(
        {
          user_id: targetUserId,
          email: d.email.toLowerCase(),
          full_name: d.full_name ?? null,
          role: d.role,
          is_active: d.is_active,
          invited_by: auth.user.id,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'admin_member.upserted',
      entityType: 'admin_member',
      entityId: saved.id,
      afterData: { email: saved.email, role: saved.role, is_active: saved.is_active }
    });

    return NextResponse.json({ member: saved }, { status: 201 });
  }

  return NextResponse.json({ error: 'Unsupported settings action' }, { status: 400 });
}
