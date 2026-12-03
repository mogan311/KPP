'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { StoreFooter } from '@/components/StoreFooter';
import { StoreHeader } from '@/components/StoreHeader';
import { useStore } from '@/components/StoreProvider';
import { INDIAN_STATES } from '@/lib/constants';
import { formatINR } from '@/lib/format';

export default function CheckoutPage() {
  const { cart, cartSubtotal, clearCart, auth } = useStore();
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [pincode, setPincode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking' | 'cod'>('upi');
  const [paymentRef, setPaymentRef] = useState('');

  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' ? crypto.randomUUID() : `chk-${Date.now()}`
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{
    order_number: string;
    bill_no: string;
    invoice_id: string;
    subtotal_inr: number;
    cgst_inr: number;
    sgst_inr: number;
    igst_inr: number;
    total_inr: number;
  } | null>(null);

  useEffect(() => {
    if (!auth.authenticated) return;
    fetch('/api/customer/profile')
      .then((r) => r.json())
      .then((data) => {
        if (data.profile) {
          setCustomerName((prev) => prev || data.profile.full_name || '');
          setCustomerEmail((prev) => prev || data.profile.email || auth.user?.email || '');
          setCustomerPhone((prev) => prev || data.profile.phone || '');
          setCustomerGstin((prev) => prev || data.profile.gstin || '');
        }
        const defAddr = (data.addresses ?? [])[0];
        if (defAddr) {
          setLine1((prev) => prev || defAddr.line1 || '');
          setLine2((prev) => prev || defAddr.line2 || '');
          setCity((prev) => prev || defAddr.city || '');
          setStateName(defAddr.state || 'Tamil Nadu');
          setPincode((prev) => prev || defAddr.pincode || '');
        }
      })
      .catch(() => {});
  }, [auth.authenticated, auth.user?.email]);

  const selectedStateObj = INDIAN_STATES.find((s) => s.name === stateName);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          customerName,
          customerEmail,
          customerPhone,
          customerGstin: customerGstin || null,
          shippingAddress: {
            line1,
            line2: line2 || null,
            city,
            state: stateName,
            stateCode: selectedStateObj?.code || null,
            pincode
          },
          paymentMethod,
          paymentRef: paymentRef || null,
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity }))
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Checkout failed.');
        return;
      }

      setReceipt(data.sale);
      clearCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error during checkout');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <StoreHeader />

      <main className="kpp-container" style={{ flex: 1, paddingTop: 32, maxWidth: 960 }}>
        {receipt ? (
          <div className="kpp-card" style={{ maxWidth: 640, margin: '20px auto' }}>
            <span className="kpp-badge kpp-badge-success">Order &amp; Tax Invoice Confirmed</span>
            <h1 className="font-serif" style={{ color: 'var(--wine)', margin: '10px 0 8px' }}>
              Thank you for your order!
            </h1>
            <p style={{ color: 'var(--muted)', marginBottom: 20 }}>
              Your handwoven saree order has been recorded atomically with stock deduction and sequential GST invoicing.
            </p>

            <div style={{ display: 'grid', gap: 8, background: '#faf5ee', padding: 16, borderRadius: 6, marginBottom: 20 }}>
              <div><strong>Order Number:</strong> {receipt.order_number}</div>
              <div><strong>Invoice Number:</strong> {receipt.bill_no}</div>
              <div><strong>Subtotal:</strong> {formatINR(receipt.subtotal_inr, 2)}</div>
              {Number(receipt.cgst_inr) > 0 && (
                <div><strong>CGST + SGST:</strong> {formatINR(receipt.cgst_inr, 2)} + {formatINR(receipt.sgst_inr, 2)}</div>
              )}
              {Number(receipt.igst_inr) > 0 && (
                <div><strong>IGST:</strong> {formatINR(receipt.igst_inr, 2)}</div>
              )}
              <div style={{ fontSize: 18, color: 'var(--wine)' }}>
                <strong>Grand Total: {formatINR(receipt.total_inr, 2)}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {auth.authenticated && (
                <a
                  href={`/api/admin/invoices/${receipt.invoice_id}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kpp-btn"
                >
                  Download Tax Invoice PDF
                </a>
              )}
              <Link href="/account" className="kpp-btn-secondary" style={{ padding: '11px 18px', borderRadius: 4 }}>
                View Order History
              </Link>
              <Link href="/shop" className="kpp-btn-secondary" style={{ padding: '11px 18px', borderRadius: 4 }}>
                Continue Shopping
              </Link>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24, alignItems: 'start' }}>
            <form onSubmit={handleSubmit} className="kpp-card" style={{ display: 'grid', gap: 14 }}>
              <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 28 }}>
                Checkout &amp; Delivery
              </h1>
              {!auth.authenticated && (
                <div style={{ fontSize: 12, background: '#faf5ee', padding: 10, borderRadius: 4, border: '1px solid var(--line)' }}>
                  Have an account? <Link href="/account" style={{ color: 'var(--wine)', fontWeight: 700, textDecoration: 'underline' }}>Sign in</Link> to auto-fill saved addresses and download invoices later.
                </div>
              )}

              <label className="kpp-label">
                Full Name *
                <input className="kpp-input" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <label className="kpp-label">
                  Email *
                  <input className="kpp-input" type="email" required value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                </label>
                <label className="kpp-label">
                  Phone *
                  <input className="kpp-input" required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
                </label>
              </div>

              <label className="kpp-label">
                Address Line 1 *
                <input className="kpp-input" required value={line1} onChange={(e) => setLine1(e.target.value)} />
              </label>
              <label className="kpp-label">
                Address Line 2 (Optional)
                <input className="kpp-input" value={line2} onChange={(e) => setLine2(e.target.value)} />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <label className="kpp-label">
                  City *
                  <input className="kpp-input" required value={city} onChange={(e) => setCity(e.target.value)} />
                </label>
                <label className="kpp-label">
                  State (Place of Supply) *
                  <select className="kpp-select" value={stateName} onChange={(e) => setStateName(e.target.value)}>
                    {INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.name}>
                        {st.name} ({st.code})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="kpp-label">
                  Pincode *
                  <input className="kpp-input" required value={pincode} onChange={(e) => setPincode(e.target.value)} />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <label className="kpp-label">
                  Customer GSTIN (Optional)
                  <input className="kpp-input" maxLength={15} value={customerGstin} onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())} />
                </label>
                <label className="kpp-label">
                  Payment Method *
                  <select className="kpp-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'upi' | 'card' | 'netbanking' | 'cod')}>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="netbanking">Netbanking</option>
                    <option value="cod">Cash on Delivery (COD)</option>
                  </select>
                </label>
              </div>

              {paymentMethod !== 'cod' && (
                <label className="kpp-label">
                  Payment Reference / UTR (Optional)
                  <input className="kpp-input" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="e.g. UPI Ref / Gateway Txn ID" />
                </label>
              )}

              {error && (
                <div style={{ padding: 10, borderRadius: 4, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: 12.5 }}>
                  {error}
                </div>
              )}

              <button type="submit" disabled={submitting || cart.length === 0} className="kpp-btn" style={{ padding: 14 }}>
                {submitting ? 'Processing Order & Invoice...' : `Place Order (${formatINR(cartSubtotal)} + GST)`}
              </button>
            </form>

            {/* Bag Summary */}
            <aside className="kpp-card">
              <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Order Summary</h2>
              {cart.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>
                  Your bag is empty. <Link href="/shop" style={{ color: 'var(--wine)', textDecoration: 'underline' }}>Browse sarees</Link>.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {cart.map((c) => (
                    <div key={c.product.id} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{c.product.name}</div>
                        <small style={{ color: 'var(--muted)' }}>SKU #{c.product.sku} &times; {c.quantity}</small>
                      </div>
                      <strong>{formatINR(Number(c.product.price_inr) * c.quantity)}</strong>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, fontSize: 15 }}>
                    <span>Taxable Subtotal</span>
                    <strong style={{ color: 'var(--wine)' }}>{formatINR(cartSubtotal)}</strong>
                  </div>
                  <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>
                    GST (CGST+SGST for intra-state or IGST for inter-state) is applied atomically from active KPP GST rules on order placement.
                  </p>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
