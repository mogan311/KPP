import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireCustomerAuth } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const cartUpsertSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(20)
});

export async function GET() {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('kpp_cart_items')
    .select('id, product_id, quantity, product:kpp_products(id, sku, name, price_inr, mrp_inr, discount_percent, image_url, stock_count, reserved_count, is_out_of_stock, is_published, tax_classification, hsn_code)')
    .eq('customer_id', auth.user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = cartUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid cart item' }, { status: 400 });
  }

  const db = createServiceRoleClient();
  await db.from('kpp_customers').upsert(
    { id: auth.user.id, email: auth.user.email ?? null },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  const { data: prod } = await db
    .from('kpp_products')
    .select('id, stock_count, reserved_count, is_out_of_stock, is_published, is_archived')
    .eq('id', parsed.data.productId)
    .maybeSingle();

  if (!prod || !prod.is_published || prod.is_archived || prod.is_out_of_stock) {
    return NextResponse.json({ error: 'Product is currently unavailable.' }, { status: 400 });
  }

  const available = Math.max(0, prod.stock_count - prod.reserved_count);
  if (parsed.data.quantity > available) {
    return NextResponse.json({ error: `Only ${available} unit(s) available in stock.` }, { status: 400 });
  }

  const { data, error } = await db
    .from('kpp_cart_items')
    .upsert(
      {
        customer_id: auth.user.id,
        product_id: parsed.data.productId,
        quantity: parsed.data.quantity,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'customer_id,product_id' }
    )
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ item: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const productId = req.nextUrl.searchParams.get('productId');
  const db = createServiceRoleClient();

  if (productId) {
    await db
      .from('kpp_cart_items')
      .delete()
      .eq('customer_id', auth.user.id)
      .eq('product_id', productId);
  } else {
    await db.from('kpp_cart_items').delete().eq('customer_id', auth.user.id);
  }

  return NextResponse.json({ ok: true });
}
