import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/auth';
import { buildInvoicePdfBuffer } from '@/lib/invoice-pdf';
import { createServiceRoleClient } from '@/lib/db/server';
import type { InvoiceRecord } from '@/lib/types';

const checkoutSchema = z.object({
  idempotencyKey: z.string().min(8).max(120),
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(6).max(24),
  customerGstin: z.string().max(20).optional().nullable(),
  shippingAddress: z.object({
    line1: z.string().min(3).max(200),
    line2: z.string().max(200).optional().nullable(),
    city: z.string().min(2).max(80),
    state: z.string().min(2).max(80),
    stateCode: z.string().max(4).optional().nullable(),
    pincode: z.string().min(4).max(12)
  }),
  paymentMethod: z.enum(['upi', 'card', 'netbanking', 'cod']),
  paymentRef: z.string().max(120).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().min(1).max(20)
      })
    )
    .min(1)
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid checkout request' },
        { status: 400 }
      );
    }

    const user = await getAuthenticatedUser();
    const db = createServiceRoleClient();
    const d = parsed.data;

    if (user) {
      await db.from('kpp_customers').upsert(
        {
          id: user.id,
          email: user.email ?? d.customerEmail,
          full_name: d.customerName,
          phone: d.customerPhone,
          gstin: d.customerGstin ?? null,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'id' }
      );
    }

    const formattedAddress = [
      d.shippingAddress.line1,
      d.shippingAddress.line2,
      d.shippingAddress.city,
      `${d.shippingAddress.state} - ${d.shippingAddress.pincode}`
    ]
      .filter(Boolean)
      .join(', ');

    const { data: saleResult, error: rpcErr } = await db.rpc('kpp_create_sale_transaction', {
      p_channel: 'online',
      p_customer_id: user?.id ?? null,
      p_customer_name: d.customerName,
      p_customer_email: d.customerEmail,
      p_customer_phone: d.customerPhone,
      p_customer_gstin: d.customerGstin ?? null,
      p_billing_address: formattedAddress,
      p_shipping_address: {
        full_name: d.customerName,
        phone: d.customerPhone,
        email: d.customerEmail,
        ...d.shippingAddress
      },
      p_place_of_supply_state: d.shippingAddress.state,
      p_place_of_supply_code: d.shippingAddress.stateCode ?? null,
      p_payment_method: d.paymentMethod,
      p_payment_ref: d.paymentRef ?? null,
      p_items: d.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
      p_actor_user_id: user?.id ?? null,
      p_idempotency_key: d.idempotencyKey,
      p_invoice_date: new Date().toISOString().slice(0, 10),
      p_notes: 'Online Storefront Checkout'
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }

    const result = saleResult as { invoice_id: string; bill_no: string; order_number: string };

    // Generate durable PDF and store in kpp-invoices bucket
    const { data: invoiceRow } = await db
      .from('kpp_invoices')
      .select('*, lines:kpp_invoice_lines(*)')
      .eq('id', result.invoice_id)
      .single();

    if (invoiceRow) {
      try {
        const pdfBuf = buildInvoicePdfBuffer(invoiceRow as InvoiceRecord);
        const pdfPath = `${invoiceRow.fiscal_year}/${invoiceRow.bill_no.replace(/\//g, '_')}.pdf`;
        const { error: upErr } = await db.storage
          .from('kpp-invoices')
          .upload(pdfPath, pdfBuf, { contentType: 'application/pdf', upsert: true });
        if (!upErr) {
          await db
            .from('kpp_invoices')
            .update({ pdf_storage_path: pdfPath })
            .eq('id', invoiceRow.id);
        }
      } catch (pdfErr) {
        console.warn('Invoice PDF archive upload warning:', pdfErr);
      }
    }

    if (user) {
      await db.from('kpp_cart_items').delete().eq('customer_id', user.id);
    }

    return NextResponse.json({ sale: saleResult, invoice: invoiceRow ?? null }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Checkout failed' },
      { status: 500 }
    );
  }
}
