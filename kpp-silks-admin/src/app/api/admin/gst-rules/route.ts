import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const gstRuleSchema = z.object({
  rule_name: z.string().min(2).max(120),
  tax_classification: z.string().min(2).max(60),
  hsn_code: z.string().min(4).max(12),
  min_unit_price_inr: z.number().min(0).default(0),
  max_unit_price_inr: z.number().min(0).optional().nullable(),
  gst_rate_pct: z.number().min(0).max(28),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  is_active: z.boolean().default(true),
  notes: z.string().max(300).optional().nullable()
});

export async function GET() {
  const auth = await requireAdminPermission('gst:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('kpp_gst_rules')
    .select('*')
    .order('tax_classification', { ascending: true })
    .order('effective_from', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ rules: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('gst:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = gstRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid GST rule' }, { status: 400 });
  }

  const d = parsed.data;
  if (d.max_unit_price_inr !== null && d.max_unit_price_inr !== undefined && d.max_unit_price_inr < d.min_unit_price_inr) {
    return NextResponse.json({ error: 'Max unit price must be >= min unit price' }, { status: 400 });
  }
  if (d.effective_to && d.effective_to < d.effective_from) {
    return NextResponse.json({ error: 'Effective To date must be >= Effective From date' }, { status: 400 });
  }

  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('kpp_gst_rules')
    .insert({ ...d, created_by: auth.user.id })
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'gst_rule.created',
    entityType: 'gst_rule',
    entityId: data.id,
    afterData: data
  });

  return NextResponse.json({ rule: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminPermission('gst:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'Rule id required' }, { status: 400 });

  const db = createServiceRoleClient();
  const { data: existing } = await db.from('kpp_gst_rules').select('*').eq('id', id).single();
  if (!existing) return NextResponse.json({ error: 'GST rule not found' }, { status: 404 });

  const { data: updated, error } = await db
    .from('kpp_gst_rules')
    .update({
      is_active: body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active,
      effective_to: body.effective_to !== undefined ? body.effective_to : existing.effective_to,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'gst_rule.updated',
    entityType: 'gst_rule',
    entityId: id,
    beforeData: existing,
    afterData: updated
  });

  return NextResponse.json({ rule: updated });
}
