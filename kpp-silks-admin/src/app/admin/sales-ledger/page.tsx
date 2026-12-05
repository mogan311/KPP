'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatDateIN, formatINR } from '@/lib/format';
import type { InvoiceRecord } from '@/lib/types';

export default function SalesLedgerPage() {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (channel) params.set('channel', channel);
    const res = await fetch(`/api/admin/invoices?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setInvoices(data.invoices ?? []);
  }, [search, channel]);

  useEffect(() => {
    load();
  }, [load]);

  const handleVoid = async (inv: InvoiceRecord) => {
    const reason = prompt(`Enter reason for voiding invoice ${inv.bill_no} (bill number will be preserved in audit history):`);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch(`/api/admin/invoices/${inv.id}/void`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Void error: ${data.error}`);
      return;
    }
    setMsg(`Invoice ${inv.bill_no} voided and sold units restocked.`);
    await load();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <div className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <div>
            <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Sales Ledger &amp; Invoice Archive</h1>
            <small style={{ color: 'var(--muted)' }}>Unified online and POS tax invoices with immutable tax snapshots and PDFs.</small>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', width: '100%', maxWidth: 400 }}>
            <input
              type="search"
              className="kpp-input"
              placeholder="Search bill no, customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ flex: '1 1 180px', minWidth: 0 }}
            />
            <select className="kpp-select" value={channel} onChange={(e) => setChannel(e.target.value)} style={{ flex: '0 1 140px', minWidth: 0 }}>
              <option value="">All Channels</option>
              <option value="online">Online</option>
              <option value="pos">POS</option>
            </select>
          </div>
        </div>

        {msg && <p style={{ color: 'var(--wine)', fontWeight: 600 }}>{msg}</p>}

        <div className="kpp-table-wrap">
          <table className="kpp-table">
            <thead>
              <tr>
                <th>Bill No.</th>
                <th>Date</th>
                <th>Channel</th>
                <th>Customer</th>
                <th>Taxable</th>
                <th>GST (C/S/I)</th>
                <th>Total</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td><strong>{inv.bill_no}</strong></td>
                  <td>{formatDateIN(inv.invoice_date)}</td>
                  <td><span className="kpp-badge">{inv.channel.toUpperCase()}</span></td>
                  <td>
                    {inv.customer_name}
                    <br />
                    <small style={{ color: 'var(--muted)' }}>{inv.customer_phone || inv.customer_email || ''}</small>
                  </td>
                  <td>{formatINR(inv.taxable_value_inr, 2)}</td>
                  <td>
                    <small>
                      C: {formatINR(inv.cgst_inr, 2)} / S: {formatINR(inv.sgst_inr, 2)} / I: {formatINR(inv.igst_inr, 2)}
                    </small>
                  </td>
                  <td><strong>{formatINR(inv.total_inr, 2)}</strong></td>
                  <td>
                    <span className={`kpp-badge ${inv.status === 'voided' ? 'kpp-badge-danger' : 'kpp-badge-success'}`}>
                      {inv.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <a
                        href={`/api/admin/invoices/${inv.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="kpp-btn"
                        style={{ padding: '5px 10px', fontSize: 11 }}
                      >
                        PDF
                      </a>
                      {inv.status === 'issued' && (
                        <button
                          type="button"
                          onClick={() => handleVoid(inv)}
                          className="kpp-btn-danger"
                          style={{ padding: '5px 10px', fontSize: 11, borderRadius: 4, cursor: 'pointer' }}
                        >
                          Void
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
