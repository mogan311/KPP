import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { ORDER_STATUSES } from '@/lib/constants';
import { createServiceRoleClient } from '@/lib/db/server';

const statusUpdateSchema = z.object({
  action: z.enum(['update_status', 'process_return']).default('update_status'),
  status: z.enum(ORDER_STATUSES).optional(),
  reason: z.string().max(300).optional(),
  restockItems: z.boolean().optional().default(true),
  refundAmountInr: z.number().min(0).optional(),
  refundMethod: z.enum(['bank_transfer', 'upi', 'card', 'cash']).optional().default('bank_transfer')
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const body = await req.json();
  const parsed = statusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid payload' }, { status: 400 });
  }

  const { id } = await context.params;
  const db = createServiceRoleClient();

  const { data: order, error: ordErr } = await db
    .from('kpp_orders')
    .select('*, items:kpp_order_items(*)')
    .eq('id', id)
    .single();

  if (ordErr || !order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  if (parsed.data.action === 'update_status') {
    const auth = await requireAdminPermission('orders:write');
    if (!auth.ok) return auth.response;

    if (!parsed.data.status) {
      return NextResponse.json({ error: 'status is required' }, { status: 400 });
    }

    const { data: updated, error } = await db
      .from('kpp_orders')
      .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorUserId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.member.role,
      action: 'order.status_updated',
      entityType: 'order',
      entityId: id,
      beforeData: { status: order.status },
      afterData: { status: updated.status }
    });

    return NextResponse.json({ order: updated });
  }

  // Process Return, Refund & Credit Note
  const auth = await requireAdminPermission('orders:refund');
  if (!auth.ok) return auth.response;

  if (!parsed.data.reason || parsed.data.reason.trim().length < 3) {
    return NextResponse.json({ error: 'Return reason is required.' }, { status: 400 });
  }

  const { data: invoice } = await db
    .from('kpp_invoices')
    .select('*')
    .eq('order_id', order.id)
    .neq('status', 'voided')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const refundTotal = parsed.data.refundAmountInr ?? Number(invoice?.total_inr ?? order.total_inr ?? 0);
  const ratio =
    invoice && Number(invoice.total_inr) > 0
      ? Math.min(1, refundTotal / Number(invoice.total_inr))
      : 1;

  let creditNoteId: string | null = null;
  if (invoice) {
    const cnNo = `KPP-CN-${Date.now().toString(36).toUpperCase()}`;
    const taxableCredit = Number((Number(invoice.taxable_value_inr) * ratio).toFixed(2));
    const cgstCredit = Number((Number(invoice.cgst_inr) * ratio).toFixed(2));
    const sgstCredit = Number((Number(invoice.sgst_inr) * ratio).toFixed(2));
    const igstCredit = Number((Number(invoice.igst_inr) * ratio).toFixed(2));

    const { data: cn, error: cnErr } = await db
      .from('kpp_credit_notes')
      .insert({
        credit_note_number: cnNo,
        invoice_id: invoice.id,
        reason: parsed.data.reason,
        taxable_value_inr: taxableCredit,
        cgst_inr: cgstCredit,
        sgst_inr: sgstCredit,
        igst_inr: igstCredit,
        total_inr: refundTotal,
        status: 'issued',
        created_by: auth.user.id
      })
      .select('*')
      .single();

    if (cnErr) return NextResponse.json({ error: cnErr.message }, { status: 500 });
    creditNoteId = cn.id;

    await db
      .from('kpp_invoices')
      .update({ status: ratio >= 0.99 ? 'credited' : 'partially_credited' })
      .eq('id', invoice.id);
  }

  if (parsed.data.restockItems && Array.isArray(order.items)) {
    for (const item of order.items) {
      if (!item.product_id) continue;
      const { data: prod } = await db
        .from('kpp_products')
        .select('stock_count')
        .eq('id', item.product_id)
        .single();
      if (prod) {
        await db
          .from('kpp_products')
          .update({
            stock_count: Number(prod.stock_count || 0) + Number(item.quantity || 0),
            is_out_of_stock: false,
            updated_at: new Date().toISOString()
          })
          .eq('id', item.product_id);

        await db.from('kpp_stock_movements').insert({
          product_id: item.product_id,
          movement_type: 'customer_return',
          quantity_delta: Number(item.quantity || 0),
          unit_cost_inr: Number(item.unit_cost_inr || 0),
          reference_type: 'order_return',
          reference_id: order.id,
          notes: `Return restock for ${order.order_number}: ${parsed.data.reason}`,
          created_by: auth.user.id
        });
      }
    }
  }

  const retNo = `RET-${Date.now().toString(36).toUpperCase()}`;
  const { data: retRecord, error: retErr } = await db
    .from('kpp_returns_refunds')
    .insert({
      return_number: retNo,
      order_id: order.id,
      invoice_id: invoice?.id ?? null,
      credit_note_id: creditNoteId,
      reason: parsed.data.reason,
      restock_items: parsed.data.restockItems,
      refund_amount_inr: refundTotal,
      refund_method: parsed.data.refundMethod,
      status: 'refunded',
      items_json: order.items ?? [],
      processed_by: auth.user.id
    })
    .select('*')
    .single();

  if (retErr) return NextResponse.json({ error: retErr.message }, { status: 500 });

  await db
    .from('kpp_orders')
    .update({
      status: 'refunded',
      payment_status: 'refunded',
      updated_at: new Date().toISOString()
    })
    .eq('id', order.id);

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'order.refunded',
    entityType: 'return_refund',
    entityId: retRecord.id,
    afterData: { order_number: order.order_number, refund_amount_inr: refundTotal, restocked: parsed.data.restockItems }
  });

  return NextResponse.json({ returnRecord: retRecord });
}
