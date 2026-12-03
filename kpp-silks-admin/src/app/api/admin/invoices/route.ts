import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission('billing:read');
  if (!auth.ok) return auth.response;

  const q = req.nextUrl.searchParams.get('q')?.trim().toLowerCase() || '';
  const channel = req.nextUrl.searchParams.get('channel') || '';

  const db = createServiceRoleClient();
  let query = db
    .from('kpp_invoices')
    .select('*, lines:kpp_invoice_lines(*)')
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(250);

  if (channel === 'online' || channel === 'pos') {
    query = query.eq('channel', channel);
  }

  const [{ data: invoices, error }, { data: creditNotes }] = await Promise.all([
    query,
    db.from('kpp_credit_notes').select('*').order('created_at', { ascending: false }).limit(100)
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const filtered = q
    ? (invoices ?? []).filter((inv) =>
        `${inv.bill_no} ${inv.customer_name} ${inv.customer_phone ?? ''} ${inv.invoice_date}`
          .toLowerCase()
          .includes(q)
      )
    : invoices ?? [];

  return NextResponse.json({ invoices: filtered, creditNotes: creditNotes ?? [] });
}
