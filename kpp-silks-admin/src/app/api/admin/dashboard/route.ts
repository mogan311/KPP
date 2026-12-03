import { NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET() {
  const auth = await requireAdminPermission('dashboard:read');
  if (!auth.ok) return auth.response;

  const db = createServiceRoleClient();
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthStr = now.toISOString().slice(0, 7);
  const activeCutoff = new Date(now.getTime() - 15 * 60 * 1000).toISOString();

  const [
    { data: customers },
    { data: sessions },
    { data: orders },
    { data: products },
    { data: rawBatches },
    { data: workOrders },
    { data: prodReceipts },
    { data: invoices },
    { data: creditNotes },
    { data: gstRules },
    { data: bizSettings },
    { data: payments }
  ] = await Promise.all([
    db.from('kpp_customers').select('id, created_at'),
    db.from('kpp_activity_sessions').select('id, actor_type, last_seen_at, duration_seconds'),
    db.from('kpp_orders').select('id, status, channel, total_inr, payment_status, placed_at'),
    db.from('kpp_products').select('id, sku, name, stock_count, reserved_count, reorder_level, is_out_of_stock, is_published, is_archived, price_inr, cost_price_inr'),
    db.from('kpp_raw_material_batches').select('id, batch_number, received_qty_grams, available_qty_grams, unit_cost_per_gram_inr, material_type_id'),
    db.from('kpp_work_orders').select('id, work_order_number, status, total_issued_grams, total_finished_grams, total_wastage_grams, total_returned_leftover_grams, total_discrepancy_grams'),
    db.from('kpp_production_receipts').select('id, finished_units, accepted_units, finished_weight_grams, wastage_grams, exceeded_tolerance, discrepancy_grams:unexplained_discrepancy_grams, received_date'),
    db.from('kpp_invoices').select('id, bill_no, channel, invoice_date, status, total_inr, taxable_value_inr, cgst_inr, sgst_inr, igst_inr'),
    db.from('kpp_credit_notes').select('id, issue_date, total_inr, status'),
    db.from('kpp_gst_rules').select('id, is_active, effective_from, effective_to'),
    db.from('kpp_business_settings').select('is_verified_for_production, wastage_tolerance_pct').eq('id', 'default').maybeSingle(),
    db.from('kpp_payments').select('id, status, amount_inr')
  ]);

  const customerList = customers ?? [];
  const signupsToday = customerList.filter((c) => String(c.created_at).startsWith(todayStr)).length;
  const signupsMonth = customerList.filter((c) => String(c.created_at).startsWith(monthStr)).length;

  const sessionList = sessions ?? [];
  const activeSessions = sessionList.filter((s) => s.last_seen_at >= activeCutoff).length;
  const avgSessionSeconds = sessionList.length
    ? Math.round(
        sessionList.reduce((sum, s) => sum + Number(s.duration_seconds || 0), 0) /
          sessionList.length
      )
    : 0;

  const orderList = orders ?? [];
  const orderBreakdown = {
    pending: orderList.filter((o) => ['placed', 'confirmed', 'packed'].includes(o.status)).length,
    dispatched: orderList.filter((o) => o.status === 'shipped').length,
    delivered: orderList.filter((o) => o.status === 'delivered').length,
    returned: orderList.filter((o) => ['return_requested', 'returned', 'refunded'].includes(o.status)).length,
    cancelled: orderList.filter((o) => o.status === 'cancelled').length,
    total: orderList.length
  };

  const activeProducts = (products ?? []).filter((p) => !p.is_archived);
  const outOfStockSkus = activeProducts.filter((p) => p.is_out_of_stock || p.stock_count <= 0);
  const lowStockSkus = activeProducts.filter(
    (p) => !p.is_out_of_stock && p.stock_count > 0 && p.stock_count <= (p.reorder_level ?? 2)
  );

  const rawBatchList = rawBatches ?? [];
  const rawAvailableGrams = rawBatchList.reduce((s, b) => s + Number(b.available_qty_grams || 0), 0);
  const rawAvailableValueInr = rawBatchList.reduce(
    (s, b) => s + Number(b.available_qty_grams || 0) * Number(b.unit_cost_per_gram_inr || 0),
    0
  );

  const activeWorkOrders = (workOrders ?? []).filter((w) => !['completed', 'cancelled'].includes(w.status));
  const rawIssuedInProgressGrams = activeWorkOrders.reduce(
    (s, w) => s + Number(w.total_issued_grams || 0),
    0
  );
  const rawAwaitingReturnGrams = activeWorkOrders.reduce(
    (s, w) =>
      s +
      Math.max(
        0,
        Number(w.total_issued_grams || 0) -
          (Number(w.total_finished_grams || 0) +
            Number(w.total_wastage_grams || 0) +
            Number(w.total_returned_leftover_grams || 0))
      ),
    0
  );

  const receiptList = prodReceipts ?? [];
  const totalIssuedWeight = (workOrders ?? []).reduce((s, w) => s + Number(w.total_issued_grams || 0), 0);
  const totalFinishedWeight = receiptList.reduce((s, r) => s + Number(r.finished_weight_grams || 0), 0);
  const totalWastageWeight = receiptList.reduce((s, r) => s + Number(r.wastage_grams || 0), 0);
  const totalFinishedUnits = receiptList.reduce((s, r) => s + Number(r.accepted_units || 0), 0);
  const productionYieldPct =
    totalIssuedWeight > 0 ? Number(((totalFinishedWeight / totalIssuedWeight) * 100).toFixed(1)) : 0;

  const validInvoices = (invoices ?? []).filter((i) => i.status !== 'voided');
  const monthInvoices = validInvoices.filter((i) => String(i.invoice_date).startsWith(monthStr));
  const onlineSalesTotal = validInvoices
    .filter((i) => i.channel === 'online')
    .reduce((s, i) => s + Number(i.total_inr || 0), 0);
  const posSalesTotal = validInvoices
    .filter((i) => i.channel === 'pos')
    .reduce((s, i) => s + Number(i.total_inr || 0), 0);
  const periodRevenueInr = monthInvoices.reduce((s, i) => s + Number(i.total_inr || 0), 0);
  const returnsTotalInr = (creditNotes ?? [])
    .filter((c) => c.status === 'issued')
    .reduce((s, c) => s + Number(c.total_inr || 0), 0);

  // Operational Alerts
  const alerts: Array<{ severity: 'critical' | 'warning' | 'info'; title: string; detail: string; href: string }> = [];

  if (!bizSettings?.is_verified_for_production) {
    alerts.push({
      severity: 'warning',
      title: 'Business & Tax Profile Unverified',
      detail: 'Provisional Kilpattu seller details & GSTIN are active. Verify in Settings before production billing.',
      href: '/admin/settings'
    });
  }

  const activeGstToday = (gstRules ?? []).filter(
    (g) =>
      g.is_active &&
      g.effective_from <= todayStr &&
      (!g.effective_to || g.effective_to >= todayStr)
  );
  if (activeGstToday.length === 0) {
    alerts.push({
      severity: 'critical',
      title: 'No Active GST Rules Configured',
      detail: 'Configure GST rules with effective dates and HSN codes before issuing invoices.',
      href: '/admin/reports'
    });
  }

  const exceededReceipts = receiptList.filter((r) => r.exceeded_tolerance);
  if (exceededReceipts.length > 0) {
    alerts.push({
      severity: 'warning',
      title: `${exceededReceipts.length} Production Weight Discrepancy Flag(s)`,
      detail: 'Work order receipts exceeded configured wastage tolerance and required manager justification.',
      href: '/admin/workers'
    });
  }

  if (outOfStockSkus.length > 0) {
    alerts.push({
      severity: 'warning',
      title: `${outOfStockSkus.length} Out-of-Stock SKU(s)`,
      detail: outOfStockSkus
        .slice(0, 4)
        .map((p) => `#${p.sku} ${p.name}`)
        .join(', '),
      href: '/admin/catalog'
    });
  }

  const failedPayments = (payments ?? []).filter((p) => p.status === 'failed');
  if (failedPayments.length > 0) {
    alerts.push({
      severity: 'critical',
      title: `${failedPayments.length} Failed Payment(s)`,
      detail: 'Review payment exceptions in Orders / Sales Ledger.',
      href: '/admin/orders'
    });
  }

  return NextResponse.json({
    refreshedAt: now.toISOString(),
    members: {
      total: customerList.length,
      today: signupsToday,
      thisMonth: signupsMonth
    },
    sessions: {
      active: activeSessions,
      avgDurationSeconds: avgSessionSeconds,
      totalTracked30d: sessionList.length,
      definition: 'Active = heartbeat within last 15 minutes; SHA-256 hashed tokens retained for 30 days.'
    },
    orders: orderBreakdown,
    inventory: {
      totalActiveSkus: activeProducts.length,
      outOfStockCount: outOfStockSkus.length,
      lowStockCount: lowStockSkus.length,
      lowStockItems: lowStockSkus.slice(0, 8),
      outOfStockItems: outOfStockSkus.slice(0, 8)
    },
    rawMaterials: {
      availableGrams: rawAvailableGrams,
      availableValueInr: Math.round(rawAvailableValueInr),
      issuedActiveGrams: rawIssuedInProgressGrams,
      awaitingReturnGrams: rawAwaitingReturnGrams
    },
    production: {
      totalIssuedWeightGrams: totalIssuedWeight,
      totalFinishedWeightGrams: totalFinishedWeight,
      totalWastageGrams: totalWastageWeight,
      totalFinishedUnits,
      yieldPct: productionYieldPct
    },
    sales: {
      onlineTotalInr: Math.round(onlineSalesTotal),
      posTotalInr: Math.round(posSalesTotal),
      invoiceCount: validInvoices.length,
      returnsTotalInr: Math.round(returnsTotalInr),
      periodRevenueInr: Math.round(periodRevenueInr),
      periodMonth: monthStr
    },
    alerts
  });
}
