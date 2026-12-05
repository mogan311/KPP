'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { currentMonthKey, formatDateIN, formatGrams, formatINR } from '@/lib/format';

interface MonthlyCloseRow {
  id: string;
  period_month: string;
  status: string;
  opening_raw_qty_grams: number;
  opening_raw_value_inr: number;
  raw_purchased_qty_grams: number;
  raw_issued_qty_grams: number;
  closing_raw_qty_grams: number;
  closing_raw_value_inr: number;
  opening_finished_units: number;
  opening_finished_value_inr: number;
  units_produced: number;
  units_sold_online: number;
  units_sold_pos: number;
  units_returned: number;
  closing_finished_units: number;
  closing_finished_value_inr: number;
  taxable_sales_inr: number;
  cgst_collected_inr: number;
  sgst_collected_inr: number;
  igst_collected_inr: number;
  returns_value_inr: number;
  labor_accrued_inr: number;
  labor_paid_inr: number;
  cogs_inr: number;
  net_profit_inr: number;
  closed_at: string;
}

export default function MonthlyClosePage() {
  const [closes, setCloses] = useState<MonthlyCloseRow[]>([]);
  const [periodMonth, setPeriodMonth] = useState(currentMonthKey());
  const [msg, setMsg] = useState('');
  const [closing, setClosing] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/monthly-close', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setCloses(data.closes ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleClosePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirm(`Lock and close accounting period ${periodMonth}? Once closed, backdated invoices cannot be posted into ${periodMonth}.`)) {
      return;
    }
    setClosing(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/monthly-close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodMonth })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to close period');
      setMsg(`Closed period ${periodMonth} and carried forward closing stock & balances.`);
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Close failed');
    } finally {
      setClosing(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <div className="kpp-card">
        <h1 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Monthly Accounting Close &amp; Carryover</h1>
        <p style={{ color: 'var(--muted)' }}>
          Generate auditable monthly closing statements carrying forward raw-material and finished-goods balances. Closed periods block backdated edits so later corrections post in open periods.
        </p>

        <form onSubmit={handleClosePeriod} style={{ display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap', marginTop: 14 }}>
          <label className="kpp-label" style={{ width: 180 }}>
            Month to Close
            <input type="month" className="kpp-input" required value={periodMonth} onChange={(e) => setPeriodMonth(e.target.value)} />
          </label>
          <button type="submit" disabled={closing} className="kpp-btn">
            {closing ? 'Closing Period...' : 'Run & Lock Monthly Close'}
          </button>
        </form>
        {msg && <p style={{ color: 'var(--wine)', fontWeight: 700, marginTop: 12 }}>{msg}</p>}
      </div>

      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Closed Period Snapshots</h2>
        {closes.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No monthly periods have been closed yet.</p>
        ) : (
          <div className="kpp-table-wrap">
            <table className="kpp-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Raw Opening &rarr; Closing</th>
                  <th>Finished Opening &rarr; Closing</th>
                  <th>Produced / Sold</th>
                  <th>Taxable Sales</th>
                  <th>GST Total</th>
                  <th>COGS</th>
                  <th>Net Profit</th>
                  <th>Closed On</th>
                </tr>
              </thead>
              <tbody>
                {closes.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.period_month}</strong><br /><span className="kpp-badge kpp-badge-success">{c.status}</span></td>
                    <td>
                      {formatGrams(c.opening_raw_qty_grams)} ({formatINR(c.opening_raw_value_inr)})
                      <br />&rarr; <strong>{formatGrams(c.closing_raw_qty_grams)} ({formatINR(c.closing_raw_value_inr)})</strong>
                    </td>
                    <td>
                      {c.opening_finished_units} ({formatINR(c.opening_finished_value_inr)})
                      <br />&rarr; <strong>{c.closing_finished_units} ({formatINR(c.closing_finished_value_inr)})</strong>
                    </td>
                    <td>
                      Prod: {c.units_produced}<br />
                      Sold: {c.units_sold_online} Online / {c.units_sold_pos} POS
                    </td>
                    <td>{formatINR(c.taxable_sales_inr, 2)}</td>
                    <td>{formatINR(Number(c.cgst_collected_inr) + Number(c.sgst_collected_inr) + Number(c.igst_collected_inr), 2)}</td>
                    <td>{formatINR(c.cogs_inr, 2)}</td>
                    <td><strong>{formatINR(c.net_profit_inr, 2)}</strong></td>
                    <td>{formatDateIN(c.closed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
