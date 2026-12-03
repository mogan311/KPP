import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hasRolePermission, recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const createWorkOrderSchema = z.object({
  action: z.literal('create_work_order'),
  worker_id: z.string().uuid(),
  product_id: z.string().uuid().optional().nullable(),
  target_sku: z.string().max(40).optional().nullable(),
  design_name: z.string().min(2).max(160),
  expected_units: z.number().int().min(1).default(1),
  agreed_rate_per_unit_inr: z.number().min(0),
  issued_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expected_completion_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().max(300).optional().nullable()
});

const issueMaterialSchema = z.object({
  action: z.literal('issue_material'),
  work_order_id: z.string().uuid(),
  batch_id: z.string().uuid(),
  issued_qty_grams: z.number().positive(),
  issued_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional().nullable()
});

const productionReceiptSchema = z.object({
  action: z.literal('record_receipt'),
  work_order_id: z.string().uuid(),
  product_id: z.string().uuid(),
  finished_units: z.number().int().min(0),
  accepted_units: z.number().int().min(0),
  finished_weight_grams: z.number().min(0),
  wastage_grams: z.number().min(0).default(0),
  usable_leftover_grams: z.number().min(0).default(0),
  returned_to_batch_id: z.string().uuid().optional().nullable(),
  quality_status: z.enum(['accepted', 'partial', 'rejected', 'rework']).default('accepted'),
  agreed_labor_rate_inr: z.number().min(0),
  discrepancy_reason: z.string().max(300).optional().nullable(),
  approve_discrepancy: z.boolean().optional().default(false),
  mark_completed: z.boolean().optional().default(false),
  received_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional().nullable()
});

export async function GET() {
  const auth = await requireAdminPermission('production:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: workOrders }, { data: issues }, { data: receipts }] = await Promise.all([
    db
      .from('kpp_work_orders')
      .select('*, worker:kpp_workers(id, worker_code, full_name), product:kpp_products(id, sku, name)')
      .order('created_at', { ascending: false })
      .limit(150),
    db
      .from('kpp_material_issues')
      .select('*, batch:kpp_raw_material_batches(batch_number), material_type:kpp_raw_material_types(name)')
      .order('created_at', { ascending: false })
      .limit(150),
    db
      .from('kpp_production_receipts')
      .select('*, worker:kpp_workers(worker_code, full_name), product:kpp_products(sku, name), work_order:kpp_work_orders(work_order_number)')
      .order('created_at', { ascending: false })
      .limit(150)
  ]);

  return NextResponse.json({
    workOrders: workOrders ?? [],
    materialIssues: issues ?? [],
    productionReceipts: receipts ?? []
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('production:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const db = createServiceRoleClient();

  if (body?.action === 'create_work_order') {
    const parsed = createWorkOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid work order' }, { status: 400 });
    }
    const d = parsed.data;
    const woNumber = `WO-${Date.now().toString(36).toUpperCase()}`;

    const { data, error } = await db
      .from('kpp_work_orders')
      .insert({
        work_order_number: woNumber,
        worker_id: d.worker_id,
        product_id: d.product_id ?? null,
        target_sku: d.target_sku ?? null,
        design_name: d.design_name,
        expected_units: d.expected_units,
        agreed_rate_per_unit_inr: d.agreed_rate_per_unit_inr,
        issued_date: d.issued_date || new Date().toISOString().slice(0, 10),
        expected_completion_date: d.expected_completion_date ?? null,
        status: 'issued',
        notes: d.notes ?? null,
        created_by: auth.user.id
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'work_order.created',
      entityType: 'work_order',
      entityId: data.id,
      afterData: data
    });

    return NextResponse.json({ workOrder: data }, { status: 201 });
  }

  if (body?.action === 'issue_material') {
    const parsed = issueMaterialSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid material issue' }, { status: 400 });
    }
    const d = parsed.data;
    const { data, error } = await db.rpc('kpp_issue_raw_material', {
      p_work_order_id: d.work_order_id,
      p_batch_id: d.batch_id,
      p_issued_qty_grams: d.issued_qty_grams,
      p_issued_date: d.issued_date || new Date().toISOString().slice(0, 10),
      p_notes: d.notes ?? null,
      p_actor_user_id: auth.user.id
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ issue: data }, { status: 201 });
  }

  if (body?.action === 'record_receipt') {
    const parsed = productionReceiptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid production receipt' }, { status: 400 });
    }
    const d = parsed.data;
    if (d.accepted_units > d.finished_units) {
      return NextResponse.json({ error: 'Accepted units cannot exceed finished units.' }, { status: 400 });
    }

    const canApprove = hasRolePermission(
      auth.member.role,
      auth.member.permissions_override,
      'production:approve_discrepancy'
    );

    const { data, error } = await db.rpc('kpp_record_production_receipt', {
      p_work_order_id: d.work_order_id,
      p_product_id: d.product_id,
      p_finished_units: d.finished_units,
      p_accepted_units: d.accepted_units,
      p_finished_weight_grams: d.finished_weight_grams,
      p_wastage_grams: d.wastage_grams,
      p_usable_leftover_grams: d.usable_leftover_grams,
      p_returned_to_batch_id: d.returned_to_batch_id ?? null,
      p_quality_status: d.quality_status,
      p_agreed_labor_rate_inr: d.agreed_labor_rate_inr,
      p_discrepancy_reason: d.discrepancy_reason ?? null,
      p_approve_discrepancy: d.approve_discrepancy && canApprove,
      p_mark_completed: d.mark_completed,
      p_received_date: d.received_date || new Date().toISOString().slice(0, 10),
      p_notes: d.notes ?? null,
      p_actor_user_id: auth.user.id
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ receipt: data }, { status: 201 });
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
}
