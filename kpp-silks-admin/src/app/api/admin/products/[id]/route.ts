import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hasRolePermission, recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { calculateSellingPrice } from '@/lib/format';
import { createServiceRoleClient } from '@/lib/db/server';

const patchSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  saree_type: z.enum(['Silk Saree', 'Normal Saree']).optional(),
  category: z.string().min(2).max(80).optional(),
  collections: z.array(z.string()).min(1).optional(),
  mrp_inr: z.number().min(1).optional(),
  discount_percent: z.number().min(0).max(99).optional(),
  cost_price_inr: z.number().min(0).optional(),
  colour: z.string().min(1).max(60).optional(),
  colour_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  material: z.string().max(160).optional().nullable(),
  weave: z.string().max(160).optional().nullable(),
  saree_length: z.string().max(120).optional().nullable(),
  blouse_details: z.string().max(240).optional().nullable(),
  hsn_code: z.string().min(4).max(12).optional(),
  tax_classification: z.string().min(2).max(60).optional(),
  description: z.string().min(1).optional(),
  care_instructions: z.string().optional().nullable(),
  stock_count: z.number().int().min(0).optional(),
  reorder_level: z.number().int().min(0).optional(),
  is_out_of_stock: z.boolean().optional(),
  is_published: z.boolean().optional(),
  is_archived: z.boolean().optional(),
  show_in_top8: z.boolean().optional(),
  show_in_handloom8: z.boolean().optional(),
  image_urls: z.array(z.string()).optional(),
  blouse_image_url: z.string().optional().nullable(),
  stock_adjustment_reason: z.string().optional()
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminPermission('catalog:write');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid update payload' },
      { status: 400 }
    );
  }

  const db = createServiceRoleClient();
  const { data: existing, error: fetchErr } = await db
    .from('kpp_products')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }

  const d = parsed.data;
  if (
    d.is_published !== undefined &&
    d.is_published !== existing.is_published &&
    !hasRolePermission(auth.member.role, auth.member.permissions_override, 'catalog:publish')
  ) {
    return NextResponse.json({ error: 'Forbidden: catalog:publish permission required' }, { status: 403 });
  }

  const nextMrp = d.mrp_inr ?? Number(existing.mrp_inr || existing.price_inr);
  const nextDisc = d.discount_percent ?? Number(existing.discount_percent || 0);
  const nextPrice =
    d.mrp_inr !== undefined || d.discount_percent !== undefined
      ? calculateSellingPrice(nextMrp, nextDisc)
      : Number(existing.price_inr);

  const updates: Record<string, unknown> = {
    ...d,
    mrp_inr: nextMrp,
    discount_percent: nextDisc,
    price_inr: nextPrice,
    updated_at: new Date().toISOString()
  };
  delete updates.stock_adjustment_reason;

  if (d.collections) {
    updates.collection_name = d.collections[0];
  }

  if (d.image_urls || d.blouse_image_url !== undefined) {
    const imgs = d.image_urls ?? existing.image_urls ?? [];
    const blouse = d.blouse_image_url !== undefined ? d.blouse_image_url : existing.blouse_image_url;
    const merged = [...imgs];
    if (blouse && !merged.includes(blouse)) merged.push(blouse);
    updates.image_urls = merged;
    updates.image_url = merged[0] || existing.image_url;
  }

  if (d.stock_count !== undefined && d.stock_count !== existing.stock_count) {
    const delta = d.stock_count - existing.stock_count;
    await db.from('kpp_stock_movements').insert({
      product_id: existing.id,
      movement_type: 'manual_adjustment',
      quantity_delta: delta,
      unit_cost_inr: d.cost_price_inr ?? existing.cost_price_inr ?? 0,
      reference_type: 'product',
      reference_id: existing.id,
      notes: d.stock_adjustment_reason || 'Inline/form catalog stock adjustment',
      created_by: auth.user.id
    });
    if (d.is_out_of_stock === undefined) {
      updates.is_out_of_stock = d.stock_count <= 0;
    }
  }

  const { data: updated, error: upErr } = await db
    .from('kpp_products')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 500 });
  }

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'product.updated',
    entityType: 'product',
    entityId: id,
    beforeData: {
      price_inr: existing.price_inr,
      stock_count: existing.stock_count,
      is_published: existing.is_published,
      is_archived: existing.is_archived
    },
    afterData: {
      price_inr: updated.price_inr,
      stock_count: updated.stock_count,
      is_published: updated.is_published,
      is_archived: updated.is_archived
    }
  });

  return NextResponse.json({ product: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminPermission('catalog:publish');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const db = createServiceRoleClient();

  // Archive instead of hard-deleting if referenced by orders/invoices/work orders
  const { data: updated, error } = await db
    .from('kpp_products')
    .update({ is_archived: true, is_published: false, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'product.archived',
    entityType: 'product',
    entityId: id,
    afterData: { sku: updated.sku, name: updated.name }
  });

  return NextResponse.json({ product: updated });
}
