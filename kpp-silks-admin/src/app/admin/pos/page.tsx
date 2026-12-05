'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { INDIAN_STATES } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import type { InvoiceRecord, Product } from '@/lib/types';

interface PosLine {
  product: Product;
  quantity: number;
  discountInr: number;
}

export default function AdminPosPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [lines, setLines] = useState<PosLine[]>([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [billingAddress, setBillingAddress] = useState('Counter Sale, Kilpattu');
  const [placeOfSupply, setPlaceOfSupply] = useState('Tamil Nadu');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank_transfer'>('cash');
  const [paymentRef, setPaymentRef] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [issuedInvoice, setIssuedInvoice] = useState<InvoiceRecord | null>(null);

  const loadProducts = useCallback(async () => {
    const res = await fetch('/api/admin/products', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const active = (data.products ?? []).filter((p: Product) => !p.is_archived && p.stock_count > 0 && !p.is_out_of_stock);
    setProducts(active);
    if (active[0]?.id) setSelectedProductId(active[0].id);
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const addLine = () => {
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) return;
    setLines((prev) => {
      const existing = prev.find((l) => l.product.id === prod.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === prod.id
            ? { ...l, quantity: Math.min(prod.stock_count, l.quantity + 1) }
            : l
        );
      }
      return [...prev, { product: prod, quantity: 1, discountInr: 0 }];
    });
  };

  const taxablePreview = lines.reduce(
    (sum, l) => sum + Math.max(0, Number(l.product.price_inr) * l.quantity - l.discountInr),
    0
  );

  const handleCompleteSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) {
      setError('Add at least one SKU to the POS bill.');
      return;
    }
    setSubmitting(true);
    setError('');

    const stObj = INDIAN_STATES.find((s) => s.name === placeOfSupply);

    try {
      const res = await fetch('/api/admin/pos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          invoiceDate,
          customerName,
          customerEmail: customerEmail || null,
          customerPhone: customerPhone || null,
          customerGstin: customerGstin || null,
          billingAddress,
          placeOfSupplyState: placeOfSupply,
          placeOfSupplyCode: stObj?.code || null,
          paymentMethod,
          paymentRef: paymentRef || null,
          items: lines.map((l) => ({
            productId: l.product.id,
            quantity: l.quantity,
            discountInr: l.discountInr
          }))
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'POS billing failed');
        return;
      }

      setIssuedInvoice(data.invoice);
      setLines([]);
      setIdempotencyKey(crypto.randomUUID());
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'POS network error');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappShareUrl = (inv: InvoiceRecord) => {
    const phone = (inv.customer_phone || '').replace(/\D/g, '').slice(-10);
    const text = `Namaskaram ${inv.customer_name},\nThank you for shopping at KPP Silks.\nInvoice No: ${inv.bill_no}\nTotal: ${formatINR(inv.total_inr, 2)}\nDirect Kilpattu Handloom Manufacturers.`;
    return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <div className="kpp-card">
        <h1 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Unified POS &amp; Counter Billing</h1>
        <p style={{ color: 'var(--muted)', margin: 0 }}>
          Generates atomic sequential invoice numbers in PostgreSQL, applies configured GST rules by HSN &amp; place of supply, deducts stock, and posts accounting journals in one transaction.
        </p>
      </div>

      {issuedInvoice && (
        <section className="kpp-card" style={{ borderColor: '#86efac', background: '#f0fdf4' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <div>
              <span className="kpp-badge kpp-badge-success">POS Invoice Saved to Archive</span>
              <h2 className="font-serif" style={{ margin: '6px 0 4px', color: 'var(--wine)' }}>
                {issuedInvoice.bill_no} — {formatINR(issuedInvoice.total_inr, 2)}
              </h2>
              <small style={{ color: 'var(--muted)' }}>
                Taxable: {formatINR(issuedInvoice.taxable_value_inr, 2)} &middot; CGST: {formatINR(issuedInvoice.cgst_inr, 2)} &middot; SGST: {formatINR(issuedInvoice.sgst_inr, 2)} &middot; IGST: {formatINR(issuedInvoice.igst_inr, 2)}
              </small>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <a href={`/api/admin/invoices/${issuedInvoice.id}/pdf`} target="_blank" rel="noopener noreferrer" className="kpp-btn">
                Open / Download Tax Invoice PDF
              </a>
              {issuedInvoice.customer_phone && (
                <a
                  href={whatsappShareUrl(issuedInvoice)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kpp-btn"
                  style={{ background: '#16a34a', borderColor: '#16a34a' }}
                >
                  Share on WhatsApp
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      <form onSubmit={handleCompleteSale} className="kpp-card" style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
          <label className="kpp-label">
            Invoice Date
            <input className="kpp-input" type="date" required value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
          </label>
          <label className="kpp-label">
            Customer Name *
            <input className="kpp-input" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </label>
          <label className="kpp-label">
            Customer Phone
            <input className="kpp-input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
          </label>
          <label className="kpp-label">
            Customer Email
            <input className="kpp-input" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
          </label>
          <label className="kpp-label">
            Customer GSTIN (Optional)
            <input className="kpp-input" maxLength={15} value={customerGstin} onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())} />
          </label>
          <label className="kpp-label">
            Place of Supply (State) *
            <select className="kpp-select" value={placeOfSupply} onChange={(e) => setPlaceOfSupply(e.target.value)}>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>{s.name} ({s.code})</option>
              ))}
            </select>
          </label>
          <label className="kpp-label">
            Payment Method *
            <select className="kpp-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </label>
          <label className="kpp-label">
            Payment Reference
            <input className="kpp-input" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="UPI Ref / Auth Code" />
          </label>
          <label className="kpp-label" style={{ gridColumn: '1 / -1' }}>
            Billing Address
            <input className="kpp-input" value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} />
          </label>
        </div>

        {/* SKU Picker */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', background: '#faf5ee', padding: 12, borderRadius: 6 }}>
          <select className="kpp-select" value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} style={{ flex: '1 1 220px', minWidth: 0 }}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                SKU #{p.sku} · {p.name} — {formatINR(p.price_inr)} (Stock: {p.stock_count})
              </option>
            ))}
          </select>
          <button type="button" onClick={addLine} className="kpp-btn">+ Add SKU to Bill</button>
        </div>

        {lines.length > 0 && (
          <div className="kpp-table-wrap">
            <table className="kpp-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Saree</th>
                  <th>HSN</th>
                  <th>Unit Price</th>
                  <th>Qty</th>
                  <th>Extra Disc (INR)</th>
                  <th>Taxable</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.product.id}>
                    <td><strong>#{l.product.sku}</strong></td>
                    <td>{l.product.name}</td>
                    <td>{l.product.hsn_code}</td>
                    <td>{formatINR(l.product.price_inr)}</td>
                    <td>
                      <input
                        type="number"
                        className="kpp-input"
                        style={{ width: 65 }}
                        min={1}
                        max={l.product.stock_count}
                        value={l.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x) =>
                              x.product.id === l.product.id ? { ...x, quantity: Number(e.target.value) } : x
                            )
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="kpp-input"
                        style={{ width: 90 }}
                        min={0}
                        value={l.discountInr}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x) =>
                              x.product.id === l.product.id ? { ...x, discountInr: Number(e.target.value) } : x
                            )
                          )
                        }
                      />
                    </td>
                    <td><strong>{formatINR(Math.max(0, Number(l.product.price_inr) * l.quantity - l.discountInr))}</strong></td>
                    <td>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((x) => x.product.id !== l.product.id))}
                        className="kpp-btn-danger"
                        style={{ padding: '4px 8px', borderRadius: 4, cursor: 'pointer' }}
                      >
                        &times;
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {error && <div style={{ padding: 10, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 4 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <strong>Pre-Tax Total: {formatINR(taxablePreview, 2)}</strong>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              GST ({placeOfSupply === 'Tamil Nadu' ? 'CGST + SGST' : 'IGST'}) applied from active GST rules on submit.
            </div>
          </div>
          <button type="submit" disabled={submitting || lines.length === 0} className="kpp-btn" style={{ padding: '12px 24px' }}>
            {submitting ? 'Generating Invoice...' : 'Complete POS Sale & Issue Invoice'}
          </button>
        </div>
      </form>
    </div>
  );
}
