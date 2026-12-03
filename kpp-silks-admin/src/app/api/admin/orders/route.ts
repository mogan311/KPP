import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET() {
  const auth = await requireAdminPermission('orders:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const [{ data: orders, error }, { data: returns }] = await Promise.all([
    db
      .from('kpp_orders')
      .select('*, items:kpp_order_items(*), invoices:kpp_invoices(id, bill_no, status, total_inr)')
      .order('placed_at', { ascending: false })
      .limit(200),
    db
      .from('kpp_returns_refunds')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ orders: orders ?? [], returns: returns ?? [] });
}
