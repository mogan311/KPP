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

const assignSareeSchema = z.object({
  action: z.literal('assign_saree'),
  worker_id: z.string().uuid(),
  saree_name: z.string().trim().min(2, 'Enter the saree name').max(160),
  product_id: z.string().uuid().optional().nullable(),
  expected_units: z.number().int().min(1).optional().default(1),
  agreed_rate_per_unit_inr: z.number().min(0).optional().default(0),
  items: z
    .array(
      z.object({
        material_type_id: z.string().uuid('Select a raw material from store inventory'),
        color: z.string().max(60).optional().default(''),
        qty: z.number().positive('Quantity given must be greater than 0')
      })
    )
    .min(1, 'Select at least one raw material from store inventory'),
  notes: z.string().max(300).optional().nullable()
});

const receiveSareeSchema = z.object({
  action: z.literal('receive_saree'),
  work_order_id: z.string().uuid(),
  received_units: z.number().int().min(0, 'Sarees received cannot be negative'),
  allocations: z
    .array(
      z.object({
        allocation_id: z.string().uuid(),
        used_qty: z.number().min(0).default(0),
        returned_qty: z.number().min(0).default(0)
      })
    )
    .default([]),
  wage_inr: z.number().min(0).optional().nullable(),
  mark_completed: z.boolean().optional().default(false),
  notes: z.string().max(300).optional().nullable()
});

export async function GET() {
  const auth = await requireAdminPermission('production:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: workOrders }, { data: issues }, { data: receipts }, { data: allocations }] = await Promise.all([
    db
      .from('kpp_work_orders')
      .select('*, worker:kpp_workers(id, worker_code, full_name, phone), product:kpp_products(id, sku, name)')
      .order('created_at', { ascending: false })
      .limit(200),
    db
      .from('kpp_material_issues')
      .select('*, batch:kpp_raw_material_batches(batch_number, color, unit_type), material_type:kpp_raw_material_types(name)')
      .order('created_at', { ascending: false })
      .limit(200),
    db
      .from('kpp_production_receipts')
      .select('*, worker:kpp_workers(worker_code, full_name, phone), product:kpp_products(sku, name), work_order:kpp_work_orders(work_order_number, design_name)')
      .order('created_at', { ascending: false })
      .limit(200),
    db
      .from('kpp_worker_material_allocations')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500)
  ]);

  return NextResponse.json({
    workOrders: workOrders ?? [],
    materialIssues: issues ?? [],
    productionReceipts: receipts ?? [],
    allocations: allocations ?? []
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('production:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const db = createServiceRoleClient();

  if (body?.action === 'assign_saree') {
    const parsed = assignSareeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid saree assignment' }, { status: 400 });
    }
    const d = parsed.data;

    const { data, error } = await db.rpc('kpp_assign_saree_and_issue', {
      p_worker_id: d.worker_id,
      p_saree_name: d.saree_name,
      p_product_id: d.product_id ?? null,
      p_expected_units: d.expected_units,
      p_agreed_rate_inr: d.agreed_rate_per_unit_inr,
      p_items: d.items,
      p_notes: d.notes ?? null,
      p_actor_user_id: auth.user.id
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'production.saree_assigned',
      entityType: 'work_order',
      entityId: String(data?.work_order_id || ''),
      afterData: { ...d, result: data }
    });

    return NextResponse.json({ assignment: data }, { status: 201 });
  }

  if (body?.action === 'receive_saree') {
    const parsed = receiveSareeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid saree receipt' }, { status: 400 });
    }
    const d = parsed.data;
    const hasMaterialUpdate = d.allocations.some((a) => a.used_qty > 0 || a.returned_qty > 0);
    if (d.received_units <= 0 && !hasMaterialUpdate && !d.mark_completed) {
      return NextResponse.json(
        { error: 'Enter sarees received inside, material used/returned, or mark as completed.' },
        { status: 400 }
      );
    }

    const { data, error } = await db.rpc('kpp_receive_worker_saree', {
      p_work_order_id: d.work_order_id,
      p_received_units: d.received_units,
      p_allocations: d.allocations,
      p_wage_inr: d.wage_inr ?? null,
      p_mark_completed: d.mark_completed,
      p_notes: d.notes ?? null,
      p_actor_user_id: auth.user.id
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'production.saree_received',
      entityType: 'work_order',
      entityId: d.work_order_id,
      afterData: { ...d, result: data }
    });

    return NextResponse.json({ receipt: data }, { status: 201 });
  }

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
