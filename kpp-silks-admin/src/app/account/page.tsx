'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { StoreFooter } from '@/components/StoreFooter';
import { StoreHeader } from '@/components/StoreHeader';
import { PasswordInput } from '@/components/PasswordInput';
import { useStore } from '@/components/StoreProvider';
import { INDIAN_STATES } from '@/lib/constants';
import { formatDateIN, formatINR } from '@/lib/format';

interface CustomerOrder {
  id: string;
  order_number: string;
  placed_at: string;
  status: string;
  payment_status: string;
  total_inr: number;
  items?: Array<{ id: string; product_name: string; sku: string; quantity: number; line_total_inr: number }>;
}

interface CustomerInvoice {
  id: string;
  bill_no: string;
  order_id: string | null;
  invoice_date: string;
  total_inr: number;
  status: string;
}

interface AddressRow {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
}

export default function AccountPage() {
  const { auth, refreshAuth, signOut } = useStore();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [invoices, setInvoices] = useState<CustomerInvoice[]>([]);
  const [addresses, setAddresses] = useState<AddressRow[]>([]);

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('Tamil Nadu');
  const [addrPin, setAddrPin] = useState('');

  const loadAccountData = useCallback(async () => {
    const [ordRes, profRes] = await Promise.all([
      fetch('/api/customer/orders'),
      fetch('/api/customer/profile')
    ]);
    if (ordRes.ok) {
      const d = await ordRes.json();
      setOrders(d.orders ?? []);
      setInvoices(d.invoices ?? []);
    }
    if (profRes.ok) {
      const p = await profRes.json();
      setAddresses(p.addresses ?? []);
      if (p.profile?.full_name) setAddrName(p.profile.full_name);
      if (p.profile?.phone) setAddrPhone(p.profile.phone);
    }
  }, []);

  useEffect(() => {
    if (auth.authenticated) {
      loadAccountData();
    }
  }, [auth.authenticated, loadAccountData]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthMsg('');
    try {
      if (mode === 'signup') {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, fullName })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Sign-up failed');
        setAuthMsg('Account created and signed in!');
      } else {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Sign-in failed');
      }
      await refreshAuth();
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const stateObj = INDIAN_STATES.find((s) => s.name === addrState);
    const res = await fetch('/api/customer/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: addrLabel,
        recipient_name: addrName,
        phone: addrPhone,
        line1: addrLine1,
        city: addrCity,
        state: addrState,
        state_code: stateObj?.code ?? null,
        pincode: addrPin,
        is_default: addresses.length === 0
      })
    });
    if (res.ok) {
      setAddrLine1('');
      setAddrCity('');
      setAddrPin('');
      await loadAccountData();
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <StoreHeader />

      <main className="kpp-container" style={{ flex: 1, paddingTop: 32, maxWidth: 960 }}>
        {!auth.authenticated ? (
          <div className="kpp-card" style={{ maxWidth: 460, margin: '24px auto' }}>
            <h1 className="font-serif" style={{ color: 'var(--wine)', marginTop: 0 }}>
              {mode === 'signin' ? 'Customer Sign In' : 'Create Customer Account'}
            </h1>
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              Access your saved delivery addresses, track saree orders, and download GST tax invoices.
            </p>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={mode === 'signin' ? 'kpp-btn' : 'kpp-btn-secondary'}
                style={{ flex: 1 }}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={mode === 'signup' ? 'kpp-btn' : 'kpp-btn-secondary'}
                style={{ flex: 1 }}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuth} style={{ display: 'grid', gap: 12 }}>
              {mode === 'signup' && (
                <label className="kpp-label">
                  Full Name
                  <input className="kpp-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </label>
              )}
              <label className="kpp-label">
                Email
                <input className="kpp-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="kpp-label">
                Password
                <PasswordInput
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {authMsg && <p style={{ margin: 0, color: 'var(--wine)', fontSize: 12.5 }}>{authMsg}</p>}
              <button type="submit" disabled={busy} className="kpp-btn">
                {busy ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Sign Up'}
              </button>
            </form>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 24 }}>
            <div className="kpp-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>My KPP Account</h1>
                <p style={{ margin: '4px 0 0', color: 'var(--muted)' }}>{auth.user?.email}</p>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <Link href="/shop" className="kpp-btn-secondary" style={{ padding: '10px 16px', borderRadius: 4 }}>
                  Shop Sarees
                </Link>
                <button type="button" onClick={signOut} className="kpp-btn">
                  Sign Out
                </button>
              </div>
            </div>

            {/* Orders */}
            <section className="kpp-card">
              <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Order History</h2>
              {orders.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>You have not placed any orders yet.</p>
              ) : (
                <div style={{ display: 'grid', gap: 12 }}>
                  {orders.map((ord) => {
                    const inv = invoices.find((i) => i.order_id === ord.id);
                    return (
                      <div key={ord.id} style={{ border: '1px solid var(--line)', borderRadius: 6, padding: 14 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                          <div>
                            <strong>{ord.order_number}</strong> &middot;{' '}
                            <span style={{ color: 'var(--muted)', fontSize: 12 }}>{formatDateIN(ord.placed_at)}</span>
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <span className="kpp-badge">{ord.status.replace('_', ' ')}</span>
                            <strong style={{ color: 'var(--wine)' }}>{formatINR(ord.total_inr, 2)}</strong>
                          </div>
                        </div>
                        {(ord.items ?? []).map((item) => (
                          <div key={item.id} style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                            {item.product_name} (SKU #{item.sku}) &times; {item.quantity} — {formatINR(item.line_total_inr, 2)}
                          </div>
                        ))}
                        {inv && (
                          <div style={{ marginTop: 10 }}>
                            <a
                              href={`/api/admin/invoices/${inv.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ fontSize: 12, color: 'var(--wine)', fontWeight: 700, textDecoration: 'underline' }}
                            >
                              Download Tax Invoice ({inv.bill_no}) &rarr;
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Saved Addresses */}
            <section className="kpp-card">
              <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Saved Addresses</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 20 }}>
                {addresses.map((a) => (
                  <div key={a.id} style={{ padding: 12, border: '1px solid var(--line)', borderRadius: 4, background: '#faf5ee' }}>
                    <strong>{a.label}</strong> — {a.recipient_name}
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                      {a.line1}, {a.city}, {a.state} - {a.pincode}
                      <br />
                      Ph: {a.phone}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddAddress} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <input className="kpp-input" placeholder="Label (Home/Office)" required value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} />
                <input className="kpp-input" placeholder="Recipient Name" required value={addrName} onChange={(e) => setAddrName(e.target.value)} />
                <input className="kpp-input" placeholder="Phone" required value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} />
                <input className="kpp-input" placeholder="Address Line 1" required value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} />
                <input className="kpp-input" placeholder="City" required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} />
                <select className="kpp-select" value={addrState} onChange={(e) => setAddrState(e.target.value)}>
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.name}>{s.name}</option>
                  ))}
                </select>
                <input className="kpp-input" placeholder="Pincode" required value={addrPin} onChange={(e) => setAddrPin(e.target.value)} />
                <button type="submit" className="kpp-btn">Save Address</button>
              </form>
            </section>
          </div>
        )}
      </main>

      <StoreFooter />
    </div>
  );
}
