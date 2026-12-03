import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminPermission } from '@/lib/auth';
import { buildInvoicePdfBuffer } from '@/lib/invoice-pdf';
import { createServiceRoleClient } from '@/lib/db/server';
import type { InvoiceRecord } from '@/lib/types';

const posSaleSchema = z.object({
  idempotencyKey: z.string().min(8).max(120),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  customerName: z.string().min(1).max(120),
  customerEmail: z.string().email().optional().nullable().or(z.literal('')),
  customerPhone: z.string().max(24).optional().nullable(),
  customerGstin: z.string().max(20).optional().nullable(),
  billingAddress: z.string().max(300).optional().nullable(),
  placeOfSupplyState: z.string().min(2).max(80),
  placeOfSupplyCode: z.string().max(4).optional().nullable(),
  paymentMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer']),
  paymentRef: z.string().max(120).optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().min(1).max(50),
        discountInr: z.number().min(0).optional().default(0)
      })
    )
    .min(1)
});

export async function POST(req: NextRequest) {
  const auth = await requireAdminPermission('billing:pos');
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = posSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid POS billing request' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = createServiceRoleClient();

  const { data: saleResult, error: rpcErr } = await db.rpc('kpp_create_sale_transaction', {
    p_channel: 'pos',
    p_customer_id: null,
    p_customer_name: d.customerName,
    p_customer_email: d.customerEmail || null,
    p_customer_phone: d.customerPhone ?? null,
    p_customer_gstin: d.customerGstin ?? null,
    p_billing_address: d.billingAddress ?? 'Counter / Walk-in POS Sale',
    p_shipping_address: {
      full_name: d.customerName,
      phone: d.customerPhone ?? '',
      state: d.placeOfSupplyState,
      address: d.billingAddress ?? 'Counter Sale'
    },
    p_place_of_supply_state: d.placeOfSupplyState,
    p_place_of_supply_code: d.placeOfSupplyCode ?? null,
    p_payment_method: d.paymentMethod,
    p_payment_ref: d.paymentRef ?? null,
    p_items: d.items.map((i) => ({
      product_id: i.productId,
      quantity: i.quantity,
      discount_inr: i.discountInr
    })),
    p_actor_user_id: auth.user.id,
    p_idempotency_key: d.idempotencyKey,
    p_invoice_date: d.invoiceDate || new Date().toISOString().slice(0, 10),
    p_notes: d.notes ?? 'POS Counter Billing'
  });

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 400 });
  }

  const result = saleResult as { invoice_id: string };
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
        await db.from('kpp_invoices').update({ pdf_storage_path: pdfPath }).eq('id', invoiceRow.id);
      }
    } catch (pdfErr) {
      console.warn('POS PDF storage warning:', pdfErr);
    }
  }

  return NextResponse.json({ sale: saleResult, invoice: invoiceRow ?? null }, { status: 201 });
}
