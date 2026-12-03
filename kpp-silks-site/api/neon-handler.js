/**
 * KPP Silks - Neon PostgreSQL Serverless Database Handler
 * Powers storefront catalog, site config, customer shopping state, and orders
 * via @neondatabase/serverless on both Cloudflare Workers and local Node server.
 */

import { neon } from '@neondatabase/serverless';

export function getDatabaseUrl(env = {}) {
  return (
    env?.DATABASE_URL ||
    (typeof process !== 'undefined' && process.env ? process.env.DATABASE_URL : '') ||
    ''
  ).trim();
}

export function getNeonSql(env = {}) {
  const url = getDatabaseUrl(env);
  if (!url) return null;
  return neon(url);
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store'
    }
  });
}

function isUuid(val) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(val || '').trim());
}

/**
 * GET /api/storefront
 * Fetches published KPP Silks products and active Site Console configuration from Neon.
 */
export async function handleStorefrontRequest(request, env = {}) {
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method Not Allowed. Use GET.' }, 405);
  }

  const sql = getNeonSql(env);
  if (!sql) {
    return jsonResponse({ error: 'Database connection is not configured (DATABASE_URL missing).' }, 503);
  }

  try {
    const [products, siteRows] = await Promise.all([
      sql.query(
        `SELECT * FROM public.kpp_products
         WHERE is_published = true AND COALESCE(is_archived, false) = false
         ORDER BY created_at DESC`
      ),
      sql.query(
        `SELECT config, custom_colors, updated_at
         FROM public.kpp_site_config
         WHERE id = 'main'
         LIMIT 1`
      )
    ]);

    const siteRow = siteRows[0] || null;
    return jsonResponse({
      source: 'neon',
      products: Array.isArray(products) ? products : [],
      siteConfig: siteRow?.config && typeof siteRow.config === 'object' ? siteRow.config : null,
      customColors: Array.isArray(siteRow?.custom_colors) ? siteRow.custom_colors : [],
      updatedAt: siteRow?.updated_at || null
    });
  } catch (err) {
    return jsonResponse({ error: err?.message || 'Failed to load storefront from Neon.' }, 500);
  }
}

/**
 * GET /api/orders?phone=...
 * POST /api/orders
 */
export async function handleOrdersRequest(request, env = {}) {
  const sql = getNeonSql(env);
  if (!sql) {
    return jsonResponse({ error: 'Database connection is not configured (DATABASE_URL missing).' }, 503);
  }

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const phone = String(url.searchParams.get('phone') || '').replace(/\D/g, '').slice(-10);
    if (!phone) {
      return jsonResponse({ orders: [] });
    }
    try {
      const rows = await sql.query(
        `SELECT * FROM public.kpp_orders
         WHERE RIGHT(REGEXP_REPLACE(COALESCE(customer_phone, ''), '\\D', '', 'g'), 10) = $1
         ORDER BY placed_at DESC
         LIMIT 50`,
        [phone]
      );
      return jsonResponse({ orders: rows || [] });
    } catch (err) {
      return jsonResponse({ error: err?.message || 'Failed to load orders.' }, 500);
    }
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed.' }, 405);
  }

  try {
    const body = await request.json();
    const orderNumber = String(body.order_number || `KPP-ORD-${Date.now().toString().slice(-6)}`).trim();
    const customerName = String(body.customer_name || body.customer?.fullName || 'Customer').trim();
    const customerPhone = String(body.customer_phone || body.customer?.phone || '').trim();
    const customerEmail = String(body.customer_email || body.customer?.email || '').trim();
    const addressText = String(body.address || '').trim();
    const shippingAddressObj =
      body.shipping_address && typeof body.shipping_address === 'object'
        ? body.shipping_address
        : {
            full_name: customerName,
            phone: customerPhone,
            email: customerEmail,
            address_line1: addressText
          };

    const items = Array.isArray(body.items) ? body.items : [];
    const totalInr = Math.max(0, Number(body.total_inr ?? body.total ?? 0) || 0);
    const subtotalInr = Math.max(0, Number(body.subtotal_inr ?? totalInr) || totalInr);
    const discountInr = Math.max(0, Number(body.discount_inr ?? 0) || 0);
    const shippingInr = Math.max(0, Number(body.shipping_inr ?? 0) || 0);

    const rawPayStatus = String(body.payment_status || 'pending').toLowerCase();
    const paymentStatus = rawPayStatus.includes('paid') ? 'paid' : 'pending';
    const rawPayMethod = String(body.payment_method || (rawPayStatus.includes('cod') ? 'cod' : 'razorpay')).toLowerCase();
    const paymentMethod = rawPayMethod.includes('cod') ? 'cod' : rawPayMethod;
    const rawOrderStatus = String(body.order_status || 'confirmed').toLowerCase();
    const orderStatus = ['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].includes(rawOrderStatus)
      ? rawOrderStatus
      : 'confirmed';

    const inserted = await sql.query(
      `INSERT INTO public.kpp_orders (
         order_number, channel, status, payment_status, payment_method,
         subtotal_inr, discount_inr, shipping_inr, total_inr,
         shipping_address, customer_name, customer_phone, customer_email,
         shipping_address_text, items_json
       ) VALUES (
         $1, 'online', $2, $3, $4,
         $5, $6, $7, $8,
         $9::jsonb, $10, $11, $12, $13, $14::jsonb
       )
       ON CONFLICT (order_number) DO UPDATE SET
         payment_status = EXCLUDED.payment_status,
         status = EXCLUDED.status,
         updated_at = now()
       RETURNING id, order_number, status, payment_status, total_inr, placed_at`,
      [
        orderNumber,
        orderStatus,
        paymentStatus,
        paymentMethod,
        subtotalInr,
        discountInr,
        shippingInr,
        totalInr,
        JSON.stringify(shippingAddressObj),
        customerName,
        customerPhone,
        customerEmail,
        addressText,
        JSON.stringify(items)
      ]
    );

    const orderRow = inserted[0];

    // Record normalized order line items when product IDs are UUIDs
    if (orderRow?.id && items.length) {
      for (const item of items) {
        const qty = Math.max(1, Number(item.qty ?? item.quantity ?? 1) || 1);
        const unitPrice = Math.max(0, Number(item.price ?? item.unit_price_inr ?? 0) || 0);
        const pid = isUuid(item.id) ? item.id : null;
        await sql.query(
          `INSERT INTO public.kpp_order_items (
             order_id, product_id, sku, product_name, quantity, unit_price_inr, line_total_inr
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            orderRow.id,
            pid,
            String(item.sku || 'KPP'),
            String(item.name || 'Handloom Saree'),
            qty,
            unitPrice,
            qty * unitPrice
          ]
        ).catch(() => {});
      }
    }

    return jsonResponse({ success: true, order: orderRow }, 201);
  } catch (err) {
    return jsonResponse({ error: err?.message || 'Failed to save order in Neon.' }, 500);
  }
}

/**
 * GET /api/customer-state?key=...
 * POST /api/customer-state
 */
export async function handleCustomerStateRequest(request, env = {}) {
  const sql = getNeonSql(env);
  if (!sql) {
    return jsonResponse({ error: 'Database connection is not configured.' }, 503);
  }

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const key = String(url.searchParams.get('key') || '').trim();
    if (!key) return jsonResponse({ cart: [], wishlist: [] });
    try {
      const rows = await sql.query(
        `SELECT cart, wishlist, updated_at FROM public.kpp_customer_state WHERE customer_key = $1 LIMIT 1`,
        [key]
      );
      return jsonResponse(rows[0] || { cart: [], wishlist: [] });
    } catch (err) {
      return jsonResponse({ error: err?.message || 'Failed to load shopping state.' }, 500);
    }
  }

  if (request.method === 'POST') {
    try {
      const body = await request.json();
      const key = String(body.customer_key || body.key || '').trim();
      if (!key) return jsonResponse({ error: 'Missing customer key.' }, 400);
      const cart = Array.isArray(body.cart) ? body.cart : [];
      const wishlist = Array.isArray(body.wishlist) ? body.wishlist : [];

      await sql.query(
        `INSERT INTO public.kpp_customer_state (customer_key, cart, wishlist, updated_at)
         VALUES ($1, $2::jsonb, $3::jsonb, now())
         ON CONFLICT (customer_key) DO UPDATE SET
           cart = EXCLUDED.cart,
           wishlist = EXCLUDED.wishlist,
           updated_at = now()`,
        [key, JSON.stringify(cart), JSON.stringify(wishlist)]
      );
      return jsonResponse({ success: true });
    } catch (err) {
      return jsonResponse({ error: err?.message || 'Failed to save shopping state.' }, 500);
    }
  }

  return jsonResponse({ error: 'Method Not Allowed.' }, 405);
}
