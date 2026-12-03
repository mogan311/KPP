import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const createMaterialTypeSchema = z.object({
  action: z.literal('create_material_type'),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  category: z.enum(['silk_yarn', 'zari', 'cotton_yarn', 'dye', 'consumable', 'other']),
  unit_of_measure: z.enum(['grams', 'kg', 'meters', 'pieces']).default('grams'),
  reorder_level_grams: z.number().min(0).default(5000),
  description: z.string().max(300).optional()
});

const createSupplierSchema = z.object({
  action: z.literal('create_supplier'),
  name: z.string().min(2).max(120),
  contact_person: z.string().max(100).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  gstin: z.string().max(20).optional().nullable(),
  address: z.string().max(250).optional().nullable(),
  state: z.string().max(80).optional().nullable(),
  state_code: z.string().max(4).optional().nullable(),
  notes: z.string().max(300).optional().nullable()
});

const recordBatchSchema = z.object({
  action: z.literal('record_batch'),
  material_type_id: z.string().uuid(),
  supplier_id: z.string().uuid().optional().nullable(),
  batch_number: z.string().min(2).max(60),
  received_qty_grams: z.number().positive(),
  purchase_cost_inr: z.number().min(0),
  supplier_invoice_no: z.string().max(60).optional().nullable(),
  received_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional().nullable()
});

export async function GET() {
  const auth = await requireAdminPermission('inventory:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: types }, { data: suppliers }, { data: batches }, { data: movements }] =
    await Promise.all([
      db.from('kpp_raw_material_types').select('*').order('name', { ascending: true }),
      db.from('kpp_suppliers').select('*').order('name', { ascending: true }),
      db
        .from('kpp_raw_material_batches')
        .select('*, material_type:kpp_raw_material_types(id, code, name, category), supplier:kpp_suppliers(id, name)')
        .order('received_date', { ascending: false })
        .limit(200),
      db
        .from('kpp_raw_material_movements')
        .select('*, batch:kpp_raw_material_batches(batch_number), material_type:kpp_raw_material_types(name)')
        .order('created_at', { ascending: false })
        .limit(150)
    ]);

  return NextResponse.json({
    materialTypes: types ?? [],
    suppliers: suppliers ?? [],
    batches: batches ?? [],
    movements: movements ?? []
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('inventory:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const db = createServiceRoleClient();

  if (body?.action === 'create_material_type') {
    const parsed = createMaterialTypeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid material type' }, { status: 400 });
    }
    const { data, error } = await db
      .from('kpp_raw_material_types')
      .insert({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        category: parsed.data.category,
        unit_of_measure: parsed.data.unit_of_measure,
        reorder_level_grams: parsed.data.reorder_level_grams,
        description: parsed.data.description ?? null
      })
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'raw_material_type.created',
      entityType: 'raw_material_type',
      entityId: data.id,
      afterData: data
    });
    return NextResponse.json({ materialType: data }, { status: 201 });
  }

  if (body?.action === 'create_supplier') {
    const parsed = createSupplierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid supplier' }, { status: 400 });
    }
    const { action: _a, ...rest } = parsed.data;
    const { data, error } = await db
      .from('kpp_suppliers')
      .insert({ ...rest, email: rest.email || null })
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'supplier.created',
      entityType: 'supplier',
      entityId: data.id,
      afterData: data
    });
    return NextResponse.json({ supplier: data }, { status: 201 });
  }

  const parsed = recordBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid batch inward payload' }, { status: 400 });
  }

  const d = parsed.data;
  const receivedDate = d.received_date || new Date().toISOString().slice(0, 10);

  const { data: batch, error: batchErr } = await db
    .from('kpp_raw_material_batches')
    .insert({
      material_type_id: d.material_type_id,
      supplier_id: d.supplier_id ?? null,
      batch_number: d.batch_number.trim(),
      received_qty_grams: d.received_qty_grams,
      available_qty_grams: d.received_qty_grams,
      purchase_cost_inr: d.purchase_cost_inr,
      supplier_invoice_no: d.supplier_invoice_no ?? null,
      received_date: receivedDate,
      notes: d.notes ?? null,
      created_by: auth.user.id
    })
    .select('*')
    .single();

  if (batchErr || !batch) {
    return NextResponse.json({ error: batchErr?.message || 'Failed to record batch' }, { status: 400 });
  }

  await db.from('kpp_raw_material_movements').insert({
    batch_id: batch.id,
    material_type_id: batch.material_type_id,
    movement_type: 'purchase_inward',
    quantity_delta_grams: d.received_qty_grams,
    unit_cost_per_gram_inr: Number(batch.unit_cost_per_gram_inr || 0),
    value_delta_inr: d.purchase_cost_inr,
    reference_type: 'batch',
    reference_id: batch.id,
    notes: d.supplier_invoice_no ? `Supplier Inv: ${d.supplier_invoice_no}` : 'Inward material batch',
    created_by: auth.user.id
  });

  if (d.purchase_cost_inr > 0) {
    const periodMonth = receivedDate.slice(0, 7);
    const { data: journal } = await db
      .from('kpp_journal_entries')
      .insert({
        entry_number: `JE-RM-${Date.now().toString(36).toUpperCase()}`,
        entry_date: receivedDate,
        period_month: periodMonth,
        source_type: 'raw_material_purchase',
        source_id: batch.id,
        description: `Raw Material Purchase Batch ${batch.batch_number}`,
        created_by: auth.user.id
      })
      .select('id')
      .single();

    if (journal) {
      await db.from('kpp_journal_lines').insert([
        {
          journal_entry_id: journal.id,
          account_code: '1200',
          account_name: 'Raw Material Inventory',
          account_type: 'asset',
          debit_inr: d.purchase_cost_inr,
          credit_inr: 0
        },
        {
          journal_entry_id: journal.id,
          account_code: '2010',
          account_name: 'Supplier Accounts Payable / Cash',
          account_type: 'liability',
          debit_inr: 0,
          credit_inr: d.purchase_cost_inr
        }
      ]);
    }
  }

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'raw_material.batch_received',
    entityType: 'raw_material_batch',
    entityId: batch.id,
    afterData: batch
  });

  return NextResponse.json({ batch }, { status: 201 });
}
