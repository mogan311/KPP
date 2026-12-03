import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const createMaterialTypeSchema = z.object({
  action: z.literal('create_material_type'),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  category: z.enum(['silk_yarn', 'zari', 'cotton_yarn', 'dye', 'consumable', 'other']),
  unit_of_measure: z.enum(['grams', 'kg', 'meters', 'pieces']).default('kg'),
  unit_type: z.enum(['kg', 'units']).optional(),
  color: z.string().max(60).optional().default(''),
  default_rate_inr: z.number().min(0).optional().default(0),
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
  color: z.string().max(60).optional().default(''),
  supplier_invoice_no: z.string().max(60).optional().nullable(),
  received_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional().nullable()
});

const addInventoryStockSchema = z.object({
  action: z.literal('add_inventory_stock'),
  material_type_id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2, 'Enter a raw material name').max(120),
  category: z.enum(['silk_yarn', 'zari', 'cotton_yarn', 'dye', 'consumable', 'other']).optional().default('silk_yarn'),
  color: z.string().trim().max(60).optional().default(''),
  unit_type: z.enum(['kg', 'units']),
  quantity: z.number().positive('Quantity must be greater than 0'),
  rate_per_unit_inr: z.number().min(0, 'Amount per KG / Unit cannot be negative'),
  supplier_id: z.string().uuid().optional().nullable(),
  supplier_invoice_no: z.string().max(60).optional().nullable(),
  received_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional().nullable()
});

export interface InventorySummaryRow {
  key: string;
  material_type_id: string;
  material_name: string;
  category: string;
  color: string;
  unit_type: 'kg' | 'units';
  in_stock_qty: number;
  total_received_qty: number;
  out_with_workers_qty: number;
  avg_rate_inr: number;
  stock_value_inr: number;
}

function roundQty(val: number): number {
  return Math.round(val * 1000) / 1000;
}

function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export async function GET() {
  const auth = await requireAdminPermission('inventory:read');
  if (!auth.ok) {
    const prodAuth = await requireAdminPermission('production:read');
    if (!prodAuth.ok) return auth.response;
  }

  const db = createServiceRoleClient();
  const [
    { data: types },
    { data: suppliers },
    { data: batches },
    { data: movements },
    { data: allocations },
    { data: receipts }
  ] = await Promise.all([
    db.from('kpp_raw_material_types').select('*').order('name', { ascending: true }),
    db.from('kpp_suppliers').select('*').order('name', { ascending: true }),
    db
      .from('kpp_raw_material_batches')
      .select('*, material_type:kpp_raw_material_types(id, code, name, category, unit_type, color), supplier:kpp_suppliers(id, name)')
      .order('received_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(400),
    db
      .from('kpp_raw_material_movements')
      .select('*, batch:kpp_raw_material_batches(batch_number), material_type:kpp_raw_material_types(name)')
      .order('created_at', { ascending: false })
      .limit(150),
    db
      .from('kpp_worker_material_allocations')
      .select('material_type_id, material_name, color, unit_type, qty_outstanding')
      .gt('qty_outstanding', 0),
    db
      .from('kpp_production_receipts')
      .select('accepted_units')
  ]);

  const typeById = new Map<string, any>((types ?? []).map((t: any) => [t.id, t]));
  const summaryMap = new Map<string, InventorySummaryRow>();

  const ensureEntry = (
    matId: string,
    matName: string,
    category: string,
    colorRaw: string,
    unitType: 'kg' | 'units'
  ): InventorySummaryRow => {
    const cleanColor = (colorRaw || '').trim();
    const key = `${matId}::${cleanColor.toLowerCase()}::${unitType}`;
    const existing = summaryMap.get(key);
    if (existing) return existing;
    const created: InventorySummaryRow = {
      key,
      material_type_id: matId,
      material_name: matName,
      category,
      color: cleanColor,
      unit_type: unitType,
      in_stock_qty: 0,
      total_received_qty: 0,
      out_with_workers_qty: 0,
      avg_rate_inr: 0,
      stock_value_inr: 0
    };
    summaryMap.set(key, created);
    return created;
  };

  for (const b of batches ?? []) {
    const t = b.material_type || typeById.get(b.material_type_id);
    if (!t) continue;
    const unitType: 'kg' | 'units' =
      (b.unit_type || t.unit_type || (t.unit_of_measure === 'pieces' ? 'units' : 'kg')) === 'units'
        ? 'units'
        : 'kg';
    const color = (b.color || t.color || '').trim();
    const availQty =
      b.available_qty !== undefined && b.available_qty !== null
        ? Number(b.available_qty)
        : unitType === 'units'
          ? Number(b.available_qty_grams || 0)
          : Number(b.available_qty_grams || 0) / 1000;
    const recvQty =
      b.received_qty !== undefined && b.received_qty !== null && Number(b.received_qty) > 0
        ? Number(b.received_qty)
        : unitType === 'units'
          ? Number(b.received_qty_grams || 0)
          : Number(b.received_qty_grams || 0) / 1000;
    const rate =
      Number(b.rate_per_unit_inr || 0) > 0
        ? Number(b.rate_per_unit_inr)
        : recvQty > 0
          ? Number(b.purchase_cost_inr || 0) / recvQty
          : Number(t.default_rate_inr || 0);

    const row = ensureEntry(t.id, t.name, t.category || 'silk_yarn', color, unitType);
    row.in_stock_qty = roundQty(row.in_stock_qty + availQty);
    row.total_received_qty = roundQty(row.total_received_qty + recvQty);
    row.stock_value_inr = roundMoney(row.stock_value_inr + availQty * rate);
    if (rate > 0 && row.avg_rate_inr === 0) {
      row.avg_rate_inr = roundMoney(rate);
    }
  }

  for (const alloc of allocations ?? []) {
    const t = typeById.get(alloc.material_type_id);
    const unitType: 'kg' | 'units' = alloc.unit_type === 'units' ? 'units' : 'kg';
    const row = ensureEntry(
      alloc.material_type_id,
      alloc.material_name || t?.name || 'Material',
      t?.category || 'silk_yarn',
      alloc.color || '',
      unitType
    );
    row.out_with_workers_qty = roundQty(row.out_with_workers_qty + Number(alloc.qty_outstanding || 0));
  }

  for (const row of summaryMap.values()) {
    if (row.in_stock_qty > 0 && row.stock_value_inr > 0) {
      row.avg_rate_inr = roundMoney(row.stock_value_inr / row.in_stock_qty);
    } else if (row.avg_rate_inr === 0) {
      row.avg_rate_inr = Number(typeById.get(row.material_type_id)?.default_rate_inr || 0);
    }
  }

  const inventorySummary = Array.from(summaryMap.values()).sort((a, b) => {
    const byName = a.material_name.localeCompare(b.material_name);
    if (byName !== 0) return byName;
    return a.color.localeCompare(b.color);
  });

  const totals = {
    in_stock_kg: roundQty(
      inventorySummary.filter((r) => r.unit_type === 'kg').reduce((s, r) => s + r.in_stock_qty, 0)
    ),
    in_stock_units: roundQty(
      inventorySummary.filter((r) => r.unit_type === 'units').reduce((s, r) => s + r.in_stock_qty, 0)
    ),
    in_stock_value_inr: roundMoney(
      inventorySummary.reduce((s, r) => s + r.stock_value_inr, 0)
    ),
    out_with_workers_kg: roundQty(
      inventorySummary.filter((r) => r.unit_type === 'kg').reduce((s, r) => s + r.out_with_workers_qty, 0)
    ),
    out_with_workers_units: roundQty(
      inventorySummary.filter((r) => r.unit_type === 'units').reduce((s, r) => s + r.out_with_workers_qty, 0)
    ),
    sarees_received_inside: (receipts ?? []).reduce(
      (s: number, r: any) => s + Number(r.accepted_units || 0),
      0
    )
  };

  return NextResponse.json({
    materialTypes: types ?? [],
    suppliers: suppliers ?? [],
    batches: batches ?? [],
    movements: movements ?? [],
    inventorySummary,
    totals
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('inventory:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const db = createServiceRoleClient();

  if (body?.action === 'add_inventory_stock') {
    const parsed = addInventoryStockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid stock entry' }, { status: 400 });
    }

    const d = parsed.data;
    const cleanName = d.name.trim();
    const cleanColor = (d.color || '').trim();
    const receivedDate = d.received_date || new Date().toISOString().slice(0, 10);

    // Find or create matching raw material type for (name, unit_type)
    let materialType: any = null;
    if (d.material_type_id) {
      const { data: byId } = await db
        .from('kpp_raw_material_types')
        .select('*')
        .eq('id', d.material_type_id)
        .maybeSingle();
      if (byId && byId.unit_type === d.unit_type) {
        materialType = byId;
      }
    }

    if (!materialType) {
      const { data: existingTypes } = await db
        .from('kpp_raw_material_types')
        .select('*')
        .eq('unit_type', d.unit_type);
      materialType = (existingTypes ?? []).find(
        (t: any) => String(t.name || '').trim().toLowerCase() === cleanName.toLowerCase()
      );
    }

    if (!materialType) {
      const slug =
        cleanName
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 14) || 'MAT';
      const uniqueCode = `RM-${slug}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      const { data: createdType, error: typeErr } = await db
        .from('kpp_raw_material_types')
        .insert({
          code: uniqueCode,
          name: cleanName,
          category: d.category,
          unit_of_measure: d.unit_type === 'units' ? 'pieces' : 'kg',
          unit_type: d.unit_type,
          color: cleanColor,
          default_rate_inr: d.rate_per_unit_inr,
          reorder_level_grams: d.unit_type === 'units' ? 10 : 5000,
          description: cleanColor ? `Color: ${cleanColor}` : null
        })
        .select('*')
        .single();

      if (typeErr || !createdType) {
        return NextResponse.json({ error: typeErr?.message || 'Failed to create raw material' }, { status: 400 });
      }
      materialType = createdType;
    } else if (d.rate_per_unit_inr > 0) {
      await db
        .from('kpp_raw_material_types')
        .update({ default_rate_inr: d.rate_per_unit_inr, updated_at: new Date().toISOString() })
        .eq('id', materialType.id);
    }

    const qtyGrams = d.unit_type === 'units' ? d.quantity : roundMoney(d.quantity * 1000);
    const totalCost = roundMoney(d.quantity * d.rate_per_unit_inr);
    const batchNumber = `STK-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

    const { data: batch, error: batchErr } = await db
      .from('kpp_raw_material_batches')
      .insert({
        material_type_id: materialType.id,
        supplier_id: d.supplier_id ?? null,
        batch_number: batchNumber,
        color: cleanColor,
        unit_type: d.unit_type,
        rate_per_unit_inr: d.rate_per_unit_inr,
        received_qty: d.quantity,
        available_qty: d.quantity,
        received_qty_grams: qtyGrams,
        available_qty_grams: qtyGrams,
        purchase_cost_inr: totalCost,
        supplier_invoice_no: d.supplier_invoice_no ?? null,
        received_date: receivedDate,
        notes: d.notes ?? (cleanColor ? `${cleanName} (${cleanColor})` : cleanName),
        created_by: auth.user.id
      })
      .select('*')
      .single();

    if (batchErr || !batch) {
      return NextResponse.json({ error: batchErr?.message || 'Failed to add stock' }, { status: 400 });
    }

    await db.from('kpp_raw_material_movements').insert({
      batch_id: batch.id,
      material_type_id: materialType.id,
      movement_type: 'purchase_inward',
      quantity_delta_grams: qtyGrams,
      unit_cost_per_gram_inr: Number(batch.unit_cost_per_gram_inr || 0),
      value_delta_inr: totalCost,
      reference_type: 'batch',
      reference_id: batch.id,
      notes: `Added ${d.quantity} ${d.unit_type} of ${cleanName}${cleanColor ? ` (${cleanColor})` : ''}`,
      created_by: auth.user.id
    });

    if (totalCost > 0) {
      const periodMonth = receivedDate.slice(0, 7);
      const { data: journal } = await db
        .from('kpp_journal_entries')
        .insert({
          entry_number: `JE-RM-${Date.now().toString(36).toUpperCase()}`,
          entry_date: receivedDate,
          period_month: periodMonth,
          source_type: 'raw_material_purchase',
          source_id: batch.id,
          description: `Raw Material Purchase: ${cleanName}${cleanColor ? ` (${cleanColor})` : ''} (${d.quantity} ${d.unit_type})`,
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
            debit_inr: totalCost,
            credit_inr: 0
          },
          {
            journal_entry_id: journal.id,
            account_code: '2010',
            account_name: 'Supplier Accounts Payable / Cash',
            account_type: 'liability',
            debit_inr: 0,
            credit_inr: totalCost
          }
        ]);
      }
    }

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'raw_material.stock_added',
      entityType: 'raw_material_batch',
      entityId: batch.id,
      afterData: batch
    });

    return NextResponse.json({ materialType, batch, total_cost_inr: totalCost }, { status: 201 });
  }

  if (body?.action === 'create_material_type') {
    const parsed = createMaterialTypeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid material type' }, { status: 400 });
    }
    const inferredUnitType =
      parsed.data.unit_type ?? (parsed.data.unit_of_measure === 'pieces' ? 'units' : 'kg');
    const { data, error } = await db
      .from('kpp_raw_material_types')
      .insert({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        category: parsed.data.category,
        unit_of_measure: parsed.data.unit_of_measure,
        unit_type: inferredUnitType,
        color: (parsed.data.color || '').trim(),
        default_rate_inr: parsed.data.default_rate_inr,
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
  const { data: matType } = await db
    .from('kpp_raw_material_types')
    .select('id, unit_type, unit_of_measure, color')
    .eq('id', d.material_type_id)
    .maybeSingle();

  const unitType: 'kg' | 'units' =
    matType?.unit_type === 'units' || matType?.unit_of_measure === 'pieces' ? 'units' : 'kg';
  const qtyUnitsOrKg = unitType === 'units' ? d.received_qty_grams : roundQty(d.received_qty_grams / 1000);
  const ratePerUnit = qtyUnitsOrKg > 0 ? roundMoney(d.purchase_cost_inr / qtyUnitsOrKg) : 0;
  const cleanColor = (d.color || matType?.color || '').trim();

  const { data: batch, error: batchErr } = await db
    .from('kpp_raw_material_batches')
    .insert({
      material_type_id: d.material_type_id,
      supplier_id: d.supplier_id ?? null,
      batch_number: d.batch_number.trim(),
      color: cleanColor,
      unit_type: unitType,
      rate_per_unit_inr: ratePerUnit,
      received_qty: qtyUnitsOrKg,
      available_qty: qtyUnitsOrKg,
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
