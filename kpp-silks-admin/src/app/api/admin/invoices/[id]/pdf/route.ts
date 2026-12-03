import { NextRequest, NextResponse } from 'next/server';
import { getActiveAdminMember, getAuthenticatedUser, hasRolePermission } from '@/lib/auth';
import { buildInvoicePdfBuffer } from '@/lib/invoice-pdf';
import { createServiceRoleClient } from '@/lib/db/server';
import type { InvoiceRecord } from '@/lib/types';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  const db = createServiceRoleClient();

  const { data: invoice, error } = await db
    .from('kpp_invoices')
    .select('*, lines:kpp_invoice_lines(*)')
    .eq('id', id)
    .single();

  if (error || !invoice) {
    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
  }

  const admin = await getActiveAdminMember(user.id);
  const canAdminRead =
    admin &&
    (hasRolePermission(admin.role, admin.permissions_override, 'billing:read') ||
      hasRolePermission(admin.role, admin.permissions_override, 'accounting:read'));
  const isOwnerCustomer = invoice.customer_id && invoice.customer_id === user.id;

  if (!canAdminRead && !isOwnerCustomer) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const pdfBuffer = buildInvoicePdfBuffer(invoice as InvoiceRecord);
  const safeFilename = `KPP_Invoice_${String(invoice.bill_no).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${safeFilename}"`,
      'Cache-Control': 'private, no-store'
    }
  });
}
