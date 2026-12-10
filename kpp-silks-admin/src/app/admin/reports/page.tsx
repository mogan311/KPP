'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { TAX_CLASSIFICATIONS } from '@/lib/constants';
import { currentMonthKey, formatDateIN, formatGrams, formatINR } from '@/lib/format';
import type { GstRule } from '@/lib/types';

interface ReportPayload {
  period: string;
  summary: {
    unitsProduced: number;
    unitsSoldOnline: number;
    unitsSoldPos: number;
    unitsSoldTotal: number;
    onlineRevenueInr: number;
    posRevenueInr: number;
    grossSalesInr: number;
    discountsInr: number;
    taxableValueInr: number;
    cgstCollectedInr: number;
    sgstCollectedInr: number;
    igstCollectedInr: number;
    totalGstCollectedInr: number;
    returnsTaxableInr: number;
    returnsTotalInr: number;
    rawPurchasedGrams: number;
    rawPurchasedInr: number;
    rawConsumedGrams: number;
    rawConsumedInr: number;
    wastageGrams: number;
    laborAccruedInr: number;
    laborPaidInr: number;
    cogsInr: number;
    netSalesExclGstInr: number;
    netProfitInr: number;
    profitBasisNote: string;
  };
  valuation: {
    rawClosingGrams: number;
    rawClosingValInr: number;
    finishedUnitsOnHand: number;
    finishedClosingValInr: number;
    finishedRetailValInr: number;
  };
  journals: Array<{
    id: string;
    entry_number: string;
    entry_date: string;
    source_type: string;
    description: string;
    lines: Array<{ id: string; account_code: string; account_name: string; debit_inr: number; credit_inr: number }>;
  }>;
}

export default function ReportsAndGstPage() {
  const [period, setPeriod] = useState(currentMonthKey());
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [rules, setRules] = useState<GstRule[]>([]);
  const [msg, setMsg] = useState('');

  // New GST rule form
  const [ruleName, setRuleName] = useState('');
  const [taxClass, setTaxClass] = useState('silk_saree');
  const [hsnCode, setHsnCode] = useState('5007');
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState('');
  const [gstRate, setGstRate] = useState(5);
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = useState('');

  const load = useCallback(async () => {
    const [repRes, gstRes] = await Promise.all([
      fetch(`/api/admin/reports?period=${period}`, { cache: 'no-store' }),
      fetch('/api/admin/gst-rules', { cache: 'no-store' })
    ]);
    if (repRes.ok) setReport(await repRes.json());
    if (gstRes.ok) {
      const g = await gstRes.json();
      setRules(g.rules ?? []);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/admin/gst-rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rule_name: ruleName,
        tax_classification: taxClass,
        hsn_code: hsnCode,
        min_unit_price_inr: minPrice,
        max_unit_price_inr: maxPrice ? Number(maxPrice) : null,
        gst_rate_pct: gstRate,
        effective_from: effectiveFrom,
        effective_to: effectiveTo || null,
        is_active: true
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setMsg(`Created GST rule "${data.rule.rule_name}" (${data.rule.gst_rate_pct}%).`);
    setRuleName('');
    await load();
  };

  const toggleRuleActive = async (rule: GstRule) => {
    const res = await fetch('/api/admin/gst-rules', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rule.id, is_active: !rule.is_active })
    });
    if (res.ok) await load();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 22 }}>
      <div className="kpp-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>GST Engine &amp; Accounting Reports</h1>
          <small style={{ color: 'var(--muted)' }}>
            Configure HSN/price-slab GST rules with effective dates and inspect period profit, COGS, tax, and inventory valuation.
          </small>
        </div>
        <label className="kpp-label" style={{ width: 170 }}>
          Reporting Period
          <input type="month" className="kpp-input" value={period} onChange={(e) => setPeriod(e.target.value)} />
        </label>
      </div>

      {/* Period Summary & Net Profit */}
      {report && (
        <>
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16 }}>
            <div className="kpp-card">
              <small style={{ color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>Taxable Sales (Excl. GST)</small>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--wine)', margin: '4px 0' }}>
                {formatINR(report.summary.taxableValueInr, 2)}
              </div>
              <small style={{ color: 'var(--muted)' }}>
                Gross: {formatINR(report.summary.grossSalesInr, 2)} &middot; Disc: {formatINR(report.summary.discountsInr, 2)}
              </small>
            </div>

            <div className="kpp-card">
              <small style={{ color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>GST Collected</small>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--wine)', margin: '4px 0' }}>
                {formatINR(report.summary.totalGstCollectedInr, 2)}
              </div>
              <small style={{ color: 'var(--muted)' }}>
                C: {formatINR(report.summary.cgstCollectedInr, 2)} &middot; S: {formatINR(report.summary.sgstCollectedInr, 2)} &middot; I: {formatINR(report.summary.igstCollectedInr, 2)}
              </small>
            </div>

            <div className="kpp-card">
              <small style={{ color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>COGS &amp; Returns</small>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--wine)', margin: '4px 0' }}>
                {formatINR(report.summary.cogsInr, 2)}
              </div>
              <small style={{ color: 'var(--muted)' }}>
                Returns (Taxable): {formatINR(report.summary.returnsTaxableInr, 2)}
              </small>
            </div>

            <div className="kpp-card" style={{ borderColor: '#c9a56d', background: '#fffcf7' }}>
              <small style={{ color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>Period Net Profit</small>
              <div style={{ fontSize: 24, fontWeight: 700, color: report.summary.netProfitInr >= 0 ? 'var(--success)' : 'var(--danger)', margin: '4px 0' }}>
                {formatINR(report.summary.netProfitInr, 2)}
              </div>
              <small style={{ color: 'var(--muted)' }}>
                Units Sold: {report.summary.unitsSoldTotal} ({report.summary.unitsSoldOnline} Online / {report.summary.unitsSoldPos} POS)
              </small>
            </div>
          </section>

          <section className="kpp-card">
            <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>
              Production, Raw Materials &amp; Stock Valuation Reconciliation
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 16 }}>
              <div style={{ background: '#faf5ee', padding: 14, borderRadius: 6 }}>
                <strong>Period Activity ({report.period})</strong>
                <div style={{ display: 'grid', gap: 6, marginTop: 8, fontSize: 13 }}>
                  <div>Units Produced: <strong>{report.summary.unitsProduced}</strong></div>
                  <div>Raw Materials Purchased: <strong>{formatGrams(report.summary.rawPurchasedGrams)} ({formatINR(report.summary.rawPurchasedInr, 2)})</strong></div>
                  <div>Raw Materials Consumed (Issued): <strong>{formatGrams(report.summary.rawConsumedGrams)} ({formatINR(report.summary.rawConsumedInr, 2)})</strong></div>
                  <div>Wastage Recorded: <strong>{formatGrams(report.summary.wastageGrams)}</strong></div>
                  <div>Weaver Labor Accrued: <strong>{formatINR(report.summary.laborAccruedInr, 2)}</strong></div>
                  <div>Weaver Labor Paid / Advances: <strong>{formatINR(report.summary.laborPaidInr, 2)}</strong></div>
                </div>
              </div>

              <div style={{ background: '#faf5ee', padding: 14, borderRadius: 6 }}>
                <strong>Current Stock Valuation</strong>
                <div style={{ display: 'grid', gap: 6, marginTop: 8, fontSize: 13 }}>
                  <div>Raw Material Closing Qty: <strong>{formatGrams(report.valuation.rawClosingGrams)}</strong></div>
                  <div>Raw Material Asset Value: <strong>{formatINR(report.valuation.rawClosingValInr, 2)}</strong></div>
                  <div>Finished Sarees on Hand: <strong>{report.valuation.finishedUnitsOnHand} units</strong></div>
                  <div>Finished Goods Cost Valuation: <strong>{formatINR(report.valuation.finishedClosingValInr, 2)}</strong></div>
                  <div>Finished Goods Retail Value: <strong>{formatINR(report.valuation.finishedRetailValInr, 2)}</strong></div>
                </div>
              </div>
            </div>
            <p style={{ marginTop: 14, marginBottom: 0, fontSize: 12, color: 'var(--muted)' }}>
              <strong>Cost &amp; Profit Basis:</strong> {report.summary.profitBasisNote}
            </p>
          </section>
        </>
      )}

      {/* Configurable GST Rules Engine */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Configurable GST Rules (Effective Dates &amp; Price Slabs)</h2>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          Billing and checkout strictly require an active rule matching the product&apos;s tax classification, unit price slab, and invoice date. No tax rates are hardcoded.
        </p>
        {msg && <p style={{ color: 'var(--wine)', fontWeight: 700 }}>{msg}</p>}

        <form onSubmit={handleCreateRule} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 175px), 1fr))', gap: 10, marginBottom: 18 }}>
          <label className="kpp-label">
            Rule Name *
            <input className="kpp-input" required value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="e.g. Silk Sarees 5% GST" />
          </label>
          <label className="kpp-label">
            Tax Classification *
            <select
              className="kpp-select"
              value={taxClass}
              onChange={(e) => {
                setTaxClass(e.target.value);
                const found = TAX_CLASSIFICATIONS.find((t) => t.value === e.target.value);
                if (found) setHsnCode(found.defaultHsn);
              }}
            >
              {TAX_CLASSIFICATIONS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </label>
          <label className="kpp-label">
            HSN Code *
            <input className="kpp-input" required value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} />
          </label>
          <label className="kpp-label">
            Min Unit Price (INR)
            <input className="kpp-input" type="number" min={0} required value={minPrice} onChange={(e) => setMinPrice(Number(e.target.value))} />
          </label>
          <label className="kpp-label">
            Max Unit Price (Optional)
            <input className="kpp-input" type="number" min={0} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="No upper limit" />
          </label>
          <label className="kpp-label">
            GST Rate (%) *
            <input className="kpp-input" type="number" min={0} max={28} step={0.1} required value={gstRate} onChange={(e) => setGstRate(Number(e.target.value))} />
          </label>
          <label className="kpp-label">
            Effective From *
            <input className="kpp-input" type="date" required value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
          </label>
          <label className="kpp-label">
            Effective To (Optional)
            <input className="kpp-input" type="date" value={effectiveTo} onChange={(e) => setEffectiveTo(e.target.value)} />
          </label>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            <button type="submit" className="kpp-btn" style={{ width: '100%' }}>+ Add GST Rule</button>
          </div>
        </form>

        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Rule Name</th>
                <th>Classification</th>
                <th>HSN</th>
                <th>Price Slab</th>
                <th>GST %</th>
                <th>Effective Window</th>
                <th>Status</th>
                <th>Toggle</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.rule_name}</strong></td>
                  <td>{r.tax_classification}</td>
                  <td>{r.hsn_code}</td>
                  <td>
                    {formatINR(r.min_unit_price_inr)} &ndash; {r.max_unit_price_inr !== null ? formatINR(r.max_unit_price_inr) : 'No limit'}
                  </td>
                  <td><strong>{r.gst_rate_pct}%</strong></td>
                  <td>{formatDateIN(r.effective_from)} &rarr; {r.effective_to ? formatDateIN(r.effective_to) : 'Ongoing'}</td>
                  <td>
                    <span className={`kpp-badge ${r.is_active ? 'kpp-badge-success' : 'kpp-badge-danger'}`}>
                      {r.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => toggleRuleActive(r)}
                      className="kpp-btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 11, borderRadius: 4, cursor: 'pointer' }}
                    >
                      {r.is_active ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Journal Entries */}
      {report && report.journals.length > 0 && (
        <section className="kpp-card">
          <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Accounting Journal Entries ({report.period})</h2>
          <div className="kpp-table-wrap">
            <table className="kpp-table">
              <thead>
                <tr>
                  <th>Entry #</th>
                  <th>Date</th>
                  <th>Source</th>
                  <th>Description</th>
                  <th>Ledger Lines</th>
                </tr>
              </thead>
              <tbody>
                {report.journals.map((j) => (
                  <tr key={j.id}>
                    <td><strong>{j.entry_number}</strong></td>
                    <td>{formatDateIN(j.entry_date)}</td>
                    <td><span className="kpp-badge">{j.source_type}</span></td>
                    <td>{j.description}</td>
                    <td>
                      {j.lines.map((l) => (
                        <div key={l.id} style={{ fontSize: 11.5 }}>
                          {l.account_code} {l.account_name}:{' '}
                          {l.debit_inr > 0 ? `Dr ${formatINR(l.debit_inr, 2)}` : `Cr ${formatINR(l.credit_inr, 2)}`}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
