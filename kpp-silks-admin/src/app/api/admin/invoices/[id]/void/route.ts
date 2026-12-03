import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog, requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

const voidSchema = z.object({
  reason: z.string().min(3).max(300)
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminPermission('billing:void');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = voidSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Void reason is required' }, { status: 400 });
  }

  const db = createServiceRoleClient();
  const { data: inv, error: invErr } = await db
    .from('kpp_invoices')
    .select('*, lines:kpp_invoice_lines(*)')
    .eq('id', id)
    .single();

  if (invErr || !inv) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
  }
  if (inv.status === 'voided') {
    return NextResponse.json({ error: 'Invoice is already voided.' }, { status: 400 });
  }

  const period = String(inv.invoice_date).slice(0, 7);
  const { data: closed } = await db
    .from('kpp_monthly_closes')
    .select('period_month')
    .eq('period_month', period)
    .eq('status', 'closed')
    .maybeSingle();

  if (closed) {
    return NextResponse.json(
      { error: `Cannot void invoice from closed period ${period}. Issue a credit note in an open period instead.` },
      { status: 400 }
    );
  }

  // Mark invoice voided while preserving its sequential bill_no
  const { error: upErr } = await db
    .from('kpp_invoices')
    .update({
      status: 'voided',
      void_reason: parsed.data.reason,
      voided_by: auth.user.id,
      voided_at: new Date().toISOString()
    })
    .eq('id', id);

  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  // Restock sold units via immutable stock movement
  for (const line of inv.lines ?? []) {
    if (!line.product_id) continue;
    const { data: prod } = await db
      .from('kpp_products')
      .select('stock_count, cost_price_inr')
      .eq('id', line.product_id)
      .single();

    if (prod) {
      await db
        .from('kpp_products')
        .update({
          stock_count: Number(prod.stock_count || 0) + Number(line.quantity || 0),
          is_out_of_stock: false,
          updated_at: new Date().toISOString()
        })
        .eq('id', line.product_id);

      await db.from('kpp_stock_movements').insert({
        product_id: line.product_id,
        movement_type: 'void_reversal',
        quantity_delta: Number(line.quantity || 0),
        unit_cost_inr: Number(prod.cost_price_inr || 0),
        reference_type: 'invoice_void',
        reference_id: inv.id,
        notes: `Voided ${inv.bill_no}: ${parsed.data.reason}`,
        created_by: auth.user.id
      });
    }
  }

  if (inv.order_id) {
    await db
      .from('kpp_orders')
      .update({ status: 'cancelled', payment_status: 'refunded', updated_at: new Date().toISOString() })
      .eq('id', inv.order_id);
  }

  await recordAuditLog({
    actorUserId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.member.role,
    action: 'invoice.voided',
    entityType: 'invoice',
    entityId: inv.id,
    afterData: { bill_no: inv.bill_no, reason: parsed.data.reason }
  });

  return NextResponse.json({ ok: true, bill_no: inv.bill_no });
}
