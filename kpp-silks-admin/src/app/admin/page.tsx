'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { formatGrams, formatINR } from '@/lib/format';

interface DashboardData {
  refreshedAt: string;
  members: { total: number; today: number; thisMonth: number };
  sessions: { active: number; avgDurationSeconds: number; totalTracked30d: number; definition: string };
  orders: { pending: number; dispatched: number; delivered: number; returned: number; cancelled: number; total: number };
  inventory: {
    totalActiveSkus: number;
    outOfStockCount: number;
    lowStockCount: number;
    lowStockItems: Array<{ id: string; sku: string; name: string; stock_count: number }>;
    outOfStockItems: Array<{ id: string; sku: string; name: string }>;
  };
  rawMaterials: { availableGrams: number; availableValueInr: number; issuedActiveGrams: number; awaitingReturnGrams: number };
  production: {
    totalIssuedWeightGrams: number;
    totalFinishedWeightGrams: number;
    totalWastageGrams: number;
    totalFinishedUnits: number;
    yieldPct: number;
  };
  sales: {
    onlineTotalInr: number;
    posTotalInr: number;
    invoiceCount: number;
    returnsTotalInr: number;
    periodRevenueInr: number;
    periodMonth: string;
  };
  alerts: Array<{ severity: 'critical' | 'warning' | 'info'; title: string; detail: string; href: string }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load dashboard');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dashboard load error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <p style={{ color: 'var(--muted)' }}>Loading live ERP metrics...</p>;
  if (error) return <div className="kpp-card" style={{ color: 'var(--danger)' }}>{error}</div>;
  if (!data) return null;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 28 }}>
            Executive Operations Dashboard
          </h1>
          <small style={{ color: 'var(--muted)' }}>
            Live source-data calculation &middot; Last refreshed {new Date(data.refreshedAt).toLocaleTimeString('en-IN')}
          </small>
        </div>
        <button type="button" onClick={load} className="kpp-btn-secondary" style={{ padding: '8px 14px', borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <RefreshCw size={14} /> Refresh Metrics
        </button>
      </div>

      {/* Operational & Reconciliation Alerts */}
      {data.alerts.length > 0 && (
        <section style={{ display: 'grid', gap: 8 }}>
          {data.alerts.map((al, i) => (
            <Link
              key={i}
              href={al.href}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 16px',
                borderRadius: 6,
                border: al.severity === 'critical' ? '1px solid #fca5a5' : '1px solid #fcd34d',
                background: al.severity === 'critical' ? '#fef2f2' : '#fffbeb',
                color: al.severity === 'critical' ? '#991b1b' : '#92400e'
              }}
            >
              <AlertTriangle size={18} />
              <div>
                <strong style={{ display: 'block', fontSize: 13 }}>{al.title}</strong>
                <span style={{ fontSize: 12 }}>{al.detail}</span>
              </div>
            </Link>
          ))}
        </section>
      )}

      {/* Primary KPI Grid */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16 }}>
        <div className="kpp-card">
          <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700 }}>
            Registered Customers
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--wine)', margin: '4px 0' }}>
            {data.members.total}
          </div>
          <small style={{ color: 'var(--muted)' }}>
            +{data.members.today} today &middot; +{data.members.thisMonth} this month
          </small>
        </div>

        <div className="kpp-card">
          <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700 }}>
            Active Sessions
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--wine)', margin: '4px 0' }}>
            {data.sessions.active}
          </div>
          <small style={{ color: 'var(--muted)' }}>
            Avg duration: {data.sessions.avgDurationSeconds}s ({data.sessions.totalTracked30d} in 30d)
          </small>
        </div>

        <div className="kpp-card">
          <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700 }}>
            Period Revenue ({data.sales.periodMonth})
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--wine)', margin: '4px 0' }}>
            {formatINR(data.sales.periodRevenueInr)}
          </div>
          <small style={{ color: 'var(--muted)' }}>
            Online: {formatINR(data.sales.onlineTotalInr)} &middot; POS: {formatINR(data.sales.posTotalInr)}
          </small>
        </div>

        <div className="kpp-card">
          <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700 }}>
            Invoices &amp; Returns
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--wine)', margin: '4px 0' }}>
            {data.sales.invoiceCount}
          </div>
          <small style={{ color: 'var(--muted)' }}>
            Credit Notes / Returns: {formatINR(data.sales.returnsTotalInr)}
          </small>
        </div>
      </section>

      {/* Orders, Raw Materials & Production */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: 16 }}>
        <div className="kpp-card">
          <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>
            Orders by Operational Status
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            <div style={{ padding: 10, background: '#faf5ee', borderRadius: 4 }}>
              <small style={{ color: 'var(--muted)' }}>Pending Fulfilment</small>
              <div style={{ fontSize: 20, fontWeight: 700 }}>{data.orders.pending}</div>
            </div>
            <div style={{ padding: 10, background: '#faf5ee', borderRadius: 4 }}>
              <small style={{ color: 'var(--muted)' }}>Dispatched / Shipped</small>
              <div style={{ fontSize: 20, fontWeight: 700 }}>{data.orders.dispatched}</div>
            </div>
            <div style={{ padding: 10, background: '#ecfdf5', borderRadius: 4 }}>
              <small style={{ color: '#065f46' }}>Delivered</small>
              <div style={{ fontSize: 20, fontWeight: 700, color: '#065f46' }}>{data.orders.delivered}</div>
            </div>
            <div style={{ padding: 10, background: '#fef2f2', borderRadius: 4 }}>
              <small style={{ color: '#991b1b' }}>Returned / Refunded</small>
              <div style={{ fontSize: 20, fontWeight: 700, color: '#991b1b' }}>{data.orders.returned}</div>
            </div>
          </div>
        </div>

        <div className="kpp-card">
          <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>
            Raw Material Stock
          </h2>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Available Yarn / Zari:</span>
              <strong>{formatGrams(data.rawMaterials.availableGrams)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Inventory Value:</span>
              <strong>{formatINR(data.rawMaterials.availableValueInr)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Issued to Active Work Orders:</span>
              <strong>{formatGrams(data.rawMaterials.issuedActiveGrams)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Awaiting Return / Reconciliation:</span>
              <strong style={{ color: 'var(--wine)' }}>{formatGrams(data.rawMaterials.awaitingReturnGrams)}</strong>
            </div>
          </div>
        </div>

        <div className="kpp-card">
          <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 20 }}>
            Weaving &amp; Production Yield
          </h2>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Total Issued Weight:</span>
              <strong>{formatGrams(data.production.totalIssuedWeightGrams)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Finished Saree Weight:</span>
              <strong>{formatGrams(data.production.totalFinishedWeightGrams)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Recorded Wastage:</span>
              <strong>{formatGrams(data.production.totalWastageGrams)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Accepted Sarees / Yield:</span>
              <strong style={{ color: 'var(--wine)' }}>
                {data.production.totalFinishedUnits} units ({data.production.yieldPct}%)
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* Low Stock & Session Definition */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 20 }}>
            Stock Alerts ({data.inventory.outOfStockCount} Out of Stock &middot; {data.inventory.lowStockCount} Low Stock)
          </h2>
          <Link href="/admin/catalog" style={{ color: 'var(--wine)', fontWeight: 600, textDecoration: 'underline' }}>
            Manage Catalog &rarr;
          </Link>
        </div>
        {data.inventory.outOfStockItems.length === 0 && data.inventory.lowStockItems.length === 0 ? (
          <p style={{ color: 'var(--muted)', margin: 0 }}>All active SKUs are adequately stocked.</p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {data.inventory.outOfStockItems.map((p) => (
              <span key={p.id} className="kpp-badge kpp-badge-danger">
                SKU #{p.sku} {p.name} (Out of stock)
              </span>
            ))}
            {data.inventory.lowStockItems.map((p) => (
              <span key={p.id} className="kpp-badge kpp-badge-warning">
                SKU #{p.sku} {p.name} ({p.stock_count} left)
              </span>
            ))}
          </div>
        )}
        <p style={{ marginTop: 14, marginBottom: 0, fontSize: 11.5, color: 'var(--muted)' }}>
          Session definition: {data.sessions.definition}
        </p>
      </section>
    </div>
  );
}
