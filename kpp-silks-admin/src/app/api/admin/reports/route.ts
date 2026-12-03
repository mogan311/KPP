import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/db/server';

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission('accounting:read');
  if (!auth.ok) return auth.response;

  const period = req.nextUrl.searchParams.get('period') || new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(period)) {
    return NextResponse.json({ error: 'period must be YYYY-MM' }, { status: 400 });
  }

  const startDate = `${period}-01`;
  const [yr, mo] = period.split('-').map(Number);
  const lastDay = new Date(yr, mo, 0).getDate();
  const endDate = `${period}-${String(lastDay).padStart(2, '0')}`;

  const db = createServiceRoleClient();

  const [
    { data: invoices },
    { data: invoiceLines },
    { data: creditNotes },
    { data: rawMovements },
    { data: rawBatches },
    { data: prodReceipts },
    { data: workerLedger },
    { data: stockMovements },
    { data: products },
    { data: journals }
  ] = await Promise.all([
    db.from('kpp_invoices').select('*').gte('invoice_date', startDate).lte('invoice_date', endDate),
    db
      .from('kpp_invoice_lines')
      .select('*, invoice:kpp_invoices!inner(channel, status, invoice_date)')
      .gte('invoice.invoice_date', startDate)
      .lte('invoice.invoice_date', endDate),
    db.from('kpp_credit_notes').select('*').gte('issue_date', startDate).lte('issue_date', endDate),
    db
      .from('kpp_raw_material_movements')
      .select('*')
      .gte('created_at', `${startDate}T00:00:00Z`)
      .lte('created_at', `${endDate}T23:59:59Z`),
    db.from('kpp_raw_material_batches').select('available_qty_grams, unit_cost_per_gram_inr'),
    db.from('kpp_production_receipts').select('*').gte('received_date', startDate).lte('received_date', endDate),
    db.from('kpp_worker_ledger').select('*').gte('entry_date', startDate).lte('entry_date', endDate),
    db
      .from('kpp_stock_movements')
      .select('*')
      .gte('created_at', `${startDate}T00:00:00Z`)
      .lte('created_at', `${endDate}T23:59:59Z`),
    db.from('kpp_products').select('id, sku, name, stock_count, cost_price_inr, price_inr, is_archived'),
    db
      .from('kpp_journal_entries')
      .select('*, lines:kpp_journal_lines(*)')
      .eq('period_month', period)
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100)
  ]);

  const activeInvoices = (invoices ?? []).filter((i) => i.status !== 'voided');
  const onlineSales = activeInvoices.filter((i) => i.channel === 'online');
  const posSales = activeInvoices.filter((i) => i.channel === 'pos');

  const grossSales = activeInvoices.reduce((s, i) => s + Number(i.subtotal_inr || 0), 0);
  const discounts = activeInvoices.reduce((s, i) => s + Number(i.discount_inr || 0), 0);
  const taxableValue = activeInvoices.reduce((s, i) => s + Number(i.taxable_value_inr || 0), 0);
  const cgst = activeInvoices.reduce((s, i) => s + Number(i.cgst_inr || 0), 0);
  const sgst = activeInvoices.reduce((s, i) => s + Number(i.sgst_inr || 0), 0);
  const igst = activeInvoices.reduce((s, i) => s + Number(i.igst_inr || 0), 0);

  const returnsTaxable = (creditNotes ?? [])
    .filter((c) => c.status === 'issued')
    .reduce((s, c) => s + Number(c.taxable_value_inr || 0), 0);
  const returnsTotal = (creditNotes ?? [])
    .filter((c) => c.status === 'issued')
    .reduce((s, c) => s + Number(c.total_inr || 0), 0);

  const validLines = (invoiceLines ?? []).filter((l) => l.invoice?.status !== 'voided');
  const unitsSoldOnline = validLines
    .filter((l) => l.invoice?.channel === 'online')
    .reduce((s, l) => s + Number(l.quantity || 0), 0);
  const unitsSoldPos = validLines
    .filter((l) => l.invoice?.channel === 'pos')
    .reduce((s, l) => s + Number(l.quantity || 0), 0);

  const unitsProduced = (prodReceipts ?? []).reduce((s, r) => s + Number(r.accepted_units || 0), 0);
  const wastageGrams = (prodReceipts ?? []).reduce((s, r) => s + Number(r.wastage_grams || 0), 0);

  const rawPurchasedGrams = (rawMovements ?? [])
    .filter((m) => m.movement_type === 'purchase_inward')
    .reduce((s, m) => s + Number(m.quantity_delta_grams || 0), 0);
  const rawPurchasedInr = (rawMovements ?? [])
    .filter((m) => m.movement_type === 'purchase_inward')
    .reduce((s, m) => s + Number(m.value_delta_inr || 0), 0);

  const rawConsumedGrams = (rawMovements ?? [])
    .filter((m) => m.movement_type === 'work_order_issue')
    .reduce((s, m) => s + Math.abs(Number(m.quantity_delta_grams || 0)), 0);
  const rawConsumedInr = (rawMovements ?? [])
    .filter((m) => m.movement_type === 'work_order_issue')
    .reduce((s, m) => s + Math.abs(Number(m.value_delta_inr || 0)), 0);

  const laborAccrued = (workerLedger ?? [])
    .filter((w) => w.entry_type === 'wage_accrual' || w.entry_type === 'bonus')
    .reduce((s, w) => s + Number(w.amount_inr || 0), 0);
  const laborPaid = (workerLedger ?? [])
    .filter((w) => w.entry_type === 'wage_payment' || w.entry_type === 'advance_given')
    .reduce((s, w) => s + Number(w.amount_inr || 0), 0);

  const cogsInr = (stockMovements ?? [])
    .filter((m) => m.movement_type === 'online_sale' || m.movement_type === 'pos_sale')
    .reduce((s, m) => s + Math.abs(Number(m.quantity_delta || 0)) * Number(m.unit_cost_inr || 0), 0);

  const rawClosingGrams = (rawBatches ?? []).reduce((s, b) => s + Number(b.available_qty_grams || 0), 0);
  const rawClosingValInr = (rawBatches ?? []).reduce(
    (s, b) => s + Number(b.available_qty_grams || 0) * Number(b.unit_cost_per_gram_inr || 0),
    0
  );

  const activeProducts = (products ?? []).filter((p) => !p.is_archived);
  const finishedUnitsOnHand = activeProducts.reduce((s, p) => s + Number(p.stock_count || 0), 0);
  const finishedClosingValInr = activeProducts.reduce(
    (s, p) => s + Number(p.stock_count || 0) * Number(p.cost_price_inr || 0),
    0
  );
  const finishedRetailValInr = activeProducts.reduce(
    (s, p) => s + Number(p.stock_count || 0) * Number(p.price_inr || 0),
    0
  );

  const netSalesExclGst = taxableValue - returnsTaxable;
  const netProfitInr = netSalesExclGst - cogsInr;

  return NextResponse.json({
    period,
    startDate,
    endDate,
    summary: {
      unitsProduced,
      unitsSoldOnline,
      unitsSoldPos,
      unitsSoldTotal: unitsSoldOnline + unitsSoldPos,
      onlineRevenueInr: onlineSales.reduce((s, i) => s + Number(i.total_inr || 0), 0),
      posRevenueInr: posSales.reduce((s, i) => s + Number(i.total_inr || 0), 0),
      grossSalesInr: grossSales,
      discountsInr: discounts,
      taxableValueInr: taxableValue,
      cgstCollectedInr: cgst,
      sgstCollectedInr: sgst,
      igstCollectedInr: igst,
      totalGstCollectedInr: cgst + sgst + igst,
      returnsTaxableInr: returnsTaxable,
      returnsTotalInr: returnsTotal,
      rawPurchasedGrams,
      rawPurchasedInr,
      rawConsumedGrams,
      rawConsumedInr,
      wastageGrams,
      laborAccruedInr: laborAccrued,
      laborPaidInr: laborPaid,
      cogsInr,
      netSalesExclGstInr: netSalesExclGst,
      netProfitInr,
      profitBasisNote:
        'Net Profit = (Taxable Sales - Taxable Returns) - COGS (unit cost of sold sarees, which already capitalizes consumed raw materials + accrued weaving labor). Raw material purchases remain Inventory Asset until consumed, and wage payments settle Wages Payable to prevent double-counting.'
    },
    valuation: {
      rawClosingGrams,
      rawClosingValInr: Math.round(rawClosingValInr),
      finishedUnitsOnHand,
      finishedClosingValInr: Math.round(finishedClosingValInr),
      finishedRetailValInr: Math.round(finishedRetailValInr)
    },
    journals: journals ?? []
  });
}
