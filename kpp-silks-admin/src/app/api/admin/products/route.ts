import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { calculateSellingPrice } from '@/lib/format';
import { createServiceRoleClient } from '@/lib/db/server';

const productPayloadSchema = z.object({
  name: z.string().min(2).max(160),
  saree_type: z.enum(['Silk Saree', 'Normal Saree']).default('Silk Saree'),
  category: z.string().min(2).max(80),
  collections: z.array(z.string()).min(1),
  mrp_inr: z.number().min(1),
  discount_percent: z.number().min(0).max(99).default(0),
  cost_price_inr: z.number().min(0).optional().default(0),
  colour: z.string().min(1).max(60),
  colour_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#8b3154'),
  material: z.string().max(160).optional().nullable(),
  weave: z.string().max(160).optional().nullable(),
  saree_length: z.string().max(120).optional().nullable(),
  blouse_details: z.string().max(240).optional().nullable(),
  unit_weight_grams: z.number().min(0).optional().nullable(),
  hsn_code: z.string().min(4).max(12).default('5007'),
  tax_classification: z.string().min(2).max(60).default('silk_saree'),
  description: z.string().min(1),
  care_instructions: z.string().optional().nullable(),
  stock_count: z.number().int().min(0).default(1),
  reorder_level: z.number().int().min(0).default(2),
  is_out_of_stock: z.boolean().default(false),
  is_published: z.boolean().default(true),
  show_in_top8: z.boolean().default(false),
  show_in_handloom8: z.boolean().default(false),
  image_urls: z.array(z.string()).default([]),
  blouse_image_url: z.string().optional().nullable()
});

export async function GET() {
  const auth = await requireAdminPermission('catalog:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('kpp_products')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ products: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('catalog:write');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = productPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid product payload' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = createServiceRoleClient();

  // Atomic concurrent-safe SKU generation
  const { data: skuVal, error: skuErr } = await db.rpc('kpp_next_sku');
  if (skuErr || !skuVal) {
    return NextResponse.json({ error: skuErr?.message || 'Could not allocate SKU' }, { status: 500 });
  }

  // Enforce max 8 showcase rule
  if (d.show_in_top8) {
    const { count } = await db
      .from('kpp_products')
      .select('id', { count: 'exact', head: true })
      .eq('show_in_top8', true);
    if ((count ?? 0) >= 8) {
      return NextResponse.json({ error: 'Top 8 showcase already has 8 sarees.' }, { status: 400 });
    }
  }
  if (d.show_in_handloom8) {
    const { count } = await db
      .from('kpp_products')
      .select('id', { count: 'exact', head: true })
      .eq('show_in_handloom8', true);
    if ((count ?? 0) >= 8) {
      return NextResponse.json({ error: 'Handwoven 8 showcase already has 8 sarees.' }, { status: 400 });
    }
  }

  const sellingPrice = calculateSellingPrice(d.mrp_inr, d.discount_percent);
  const slugBase =
    d.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'saree';
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const finalImageUrls = [...d.image_urls];
  if (d.blouse_image_url && !finalImageUrls.includes(d.blouse_image_url)) {
    finalImageUrls.push(d.blouse_image_url);
  }
  const primaryImage = finalImageUrls[0] || null;

  const { data: catRow } = await db
    .from('kpp_categories')
    .select('id')
    .ilike('name', d.category)
    .maybeSingle();

  const { data: colRow } = await db
    .from('kpp_colour_swatches')
    .select('id')
    .ilike('name', d.colour)
    .maybeSingle();

  const { data: created, error } = await db
    .from('kpp_products')
    .insert({
      slug,
      sku: String(skuVal),
      name: d.name,
      saree_type: d.saree_type,
      collection_name: d.collections[0],
      collections: d.collections,
      category: d.category,
      category_id: catRow?.id ?? null,
      mrp_inr: d.mrp_inr,
      discount_percent: d.discount_percent,
      price_inr: sellingPrice,
      cost_price_inr: d.cost_price_inr,
      colour: d.colour,
      colour_hex: d.colour_hex,
      colour_id: colRow?.id ?? null,
      material: d.material ?? '100% Pure Mulberry Silk',
      weave: d.weave ?? 'Traditional Handloom',
      saree_length: d.saree_length ?? '6.3 metres',
      blouse_details: d.blouse_details ?? 'Unstitched matching blouse piece included',
      unit_weight_grams: d.unit_weight_grams ?? 650,
      hsn_code: d.hsn_code,
      tax_classification: d.tax_classification,
      description: d.description,
      care_instructions: d.care_instructions ?? 'Dry clean only. Silk Mark certified.',
      stock_count: d.stock_count,
      reorder_level: d.reorder_level,
      is_out_of_stock: d.is_out_of_stock || d.stock_count <= 0,
      blouse_image_url: d.blouse_image_url ?? null,
      image_url: primaryImage,
      image_urls: finalImageUrls,
      is_published: d.is_published,
      show_in_top8: d.show_in_top8,
      top8_order: d.show_in_top8 ? 8 : 0,
      show_in_handloom8: d.show_in_handloom8,
      handloom8_order: d.show_in_handloom8 ? 8 : 0,
      created_by: auth.user.id
    })
    .select('*')
    .single();

  if (error || !created) {
    return NextResponse.json({ error: error?.message || 'Failed to create product' }, { status: 500 });
  }

  // Record opening stock movement if initial stock > 0
  if (d.stock_count > 0) {
    await db.from('kpp_stock_movements').insert({
      product_id: created.id,
      movement_type: 'opening',
      quantity_delta: d.stock_count,
      unit_cost_inr: d.cost_price_inr,
      reference_type: 'product',
      reference_id: created.id,
      notes: 'Initial catalog upload stock',
      created_by: auth.user.id
    });
  }

  // Sync normalized image records
  if (finalImageUrls.length > 0) {
    await db.from('kpp_product_images').insert(
      finalImageUrls.map((url, idx) => ({
        product_id: created.id,
        image_url: url,
        image_role: url === d.blouse_image_url ? 'blouse' : idx === 0 ? 'primary' : 'gallery',
        sort_order: idx + 1
      }))
    );
  }

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'product.created',
    entityType: 'product',
    entityId: created.id,
    afterData: { sku: created.sku, name: created.name, price_inr: created.price_inr, stock_count: created.stock_count }
  });

  return NextResponse.json({ product: created }, { status: 201 });
}
