import { NextResponse } from 'next/server';
import { requireCustomerAuth } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET() {
  const auth = await requireCustomerAuth();
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: orders, error: ordErr }, { data: invoices }] = await Promise.all([
    db
      .from('kpp_orders')
      .select('*, items:kpp_order_items(*)')
      .eq('customer_id', auth.user.id)
      .order('placed_at', { ascending: false }),
    db
      .from('kpp_invoices')
      .select('id, bill_no, invoice_date, order_id, total_inr, status, tax_mode, cgst_inr, sgst_inr, igst_inr')
      .eq('customer_id', auth.user.id)
      .order('invoice_date', { ascending: false })
  ]);

  if (ordErr) return NextResponse.json({ error: ordErr.message }, { status: 500 });
  return NextResponse.json({ orders: orders ?? [], invoices: invoices ?? [] });
}
