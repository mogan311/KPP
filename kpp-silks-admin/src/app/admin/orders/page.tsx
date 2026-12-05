'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ORDER_STATUSES } from '@/lib/constants';
import { formatDateIN, formatINR } from '@/lib/format';

interface AdminOrderRow {
  id: string;
  order_number: string;
  channel: string;
  placed_at: string;
  status: string;
  payment_status: string;
  payment_method: string | null;
  total_inr: number;
  shipping_address: Record<string, string> | null;
  invoices?: Array<{ id: string; bill_no: string; status: string }>;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [returnTarget, setReturnTarget] = useState<AdminOrderRow | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [refundAmount, setRefundAmount] = useState(0);
  const [restock, setRestock] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/admin/orders', { cache: 'no-store' });
    const data = await res.json();
    setOrders(data.orders ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (id: string, status: string) => {
    const res = await fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_status', status })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setMsg(`Order status updated to "${status}".`);
    await load();
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    const res = await fetch(`/api/admin/orders/${returnTarget.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'process_return',
        reason: returnReason,
        refundAmountInr: refundAmount,
        restockItems: restock
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Return failed: ${data.error}`);
      return;
    }
    setMsg(`Return processed (${data.returnRecord.return_number}). Credit note & inventory updated.`);
    setReturnTarget(null);
    setReturnReason('');
    await load();
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <div className="kpp-card">
        <h1 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Customer Orders &amp; Fulfilment</h1>
        <p style={{ color: 'var(--muted)', margin: '0 0 12px' }}>
          Manage online &amp; POS orders across placed, confirmed, packed, shipped, delivered, cancelled, and return/refund workflows.
        </p>
        {msg && <div style={{ marginBottom: 12, color: 'var(--wine)', fontWeight: 600 }}>{msg}</div>}

        {loading ? (
          <p style={{ color: 'var(--muted)' }}>Loading orders...</p>
        ) : (
          <div className="kpp-table-wrap">
            <table className="kpp-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Date</th>
                  <th>Channel</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Invoice</th>
                  <th>Status</th>
                  <th>Return / Refund</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><strong>{o.order_number}</strong></td>
                    <td>{formatDateIN(o.placed_at)}</td>
                    <td><span className="kpp-badge">{o.channel.toUpperCase()}</span></td>
                    <td>
                      {o.shipping_address?.full_name || 'Customer'}
                      <br />
                      <small style={{ color: 'var(--muted)' }}>
                        {o.shipping_address?.city || ''} {o.shipping_address?.state || ''}
                      </small>
                    </td>
                    <td><strong>{formatINR(o.total_inr, 2)}</strong></td>
                    <td>
                      {o.invoices?.[0] ? (
                        <a
                          href={`/api/admin/invoices/${o.invoices[0].id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--wine)', textDecoration: 'underline', fontWeight: 600 }}
                        >
                          {o.invoices[0].bill_no}
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <select
                        className="kpp-select"
                        value={o.status}
                        onChange={(e) => updateStatus(o.id, e.target.value)}
                        style={{ padding: '5px 8px', width: 155 }}
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {o.status !== 'refunded' && o.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReturnTarget(o);
                            setRefundAmount(Number(o.total_inr));
                          }}
                          className="kpp-btn-secondary"
                          style={{ padding: '5px 10px', fontSize: 11, borderRadius: 4, cursor: 'pointer' }}
                        >
                          Return / Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {returnTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 999, display: 'grid', placeItems: 'center', padding: 16 }}>
          <form onSubmit={handleReturnSubmit} className="kpp-card" style={{ maxWidth: 460, width: '100%', display: 'grid', gap: 12 }}>
            <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>
              Process Return &amp; Credit Note ({returnTarget.order_number})
            </h2>
            <label className="kpp-label">
              Return Reason *
              <input className="kpp-input" required value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="e.g. Colour exchange / damaged in transit" />
            </label>
            <label className="kpp-label">
              Refund Amount (INR) *
              <input className="kpp-input" type="number" min={0} step={0.01} required value={refundAmount} onChange={(e) => setRefundAmount(Number(e.target.value))} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
              Restock returned saree(s) into finished inventory
            </label>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setReturnTarget(null)} className="kpp-btn-secondary" style={{ padding: '9px 14px', borderRadius: 4 }}>
                Cancel
              </button>
              <button type="submit" className="kpp-btn">Confirm Return &amp; Credit Note</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
