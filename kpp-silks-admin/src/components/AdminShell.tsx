'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  Boxes,
  CalendarCheck,
  ExternalLink,
  Factory,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  X
} from 'lucide-react';
import type { PermissionKey } from '@/lib/types';
import { useStore } from './StoreProvider';

interface NavItem {
  label: string;
  href: string;
  permission: PermissionKey;
  icon: React.ComponentType<{ size?: number }>;
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/admin', permission: 'dashboard:read', icon: LayoutDashboard },
  { label: 'Catalog', href: '/admin/catalog', permission: 'catalog:read', icon: Package },
  { label: 'Orders', href: '/admin/orders', permission: 'orders:read', icon: ShoppingCart },
  { label: 'Raw Materials', href: '/admin/raw-materials', permission: 'inventory:read', icon: Boxes },
  { label: 'Workers & Production', href: '/admin/workers', permission: 'production:read', icon: Factory },
  { label: 'Billing / POS', href: '/admin/pos', permission: 'billing:pos', icon: Receipt },
  { label: 'Sales Ledger', href: '/admin/sales-ledger', permission: 'billing:read', icon: BookOpen },
  { label: 'GST & Accounting Reports', href: '/admin/reports', permission: 'accounting:read', icon: FileSpreadsheet },
  { label: 'Monthly Close', href: '/admin/monthly-close', permission: 'accounting:read', icon: CalendarCheck },
  { label: 'Site Console', href: '/admin/site-console', permission: 'site:read', icon: Globe },
  { label: 'Settings & Audit Log', href: '/admin/settings', permission: 'dashboard:read', icon: Settings }
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { auth, refreshAuth, signOut } = useStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Sign-in failed');
      await refreshAuth();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (auth.loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
        Verifying KPP Staff Session...
      </div>
    );
  }

  if (!auth.authenticated || !auth.adminMember) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--cream)', padding: 20 }}>
        <div className="kpp-card" style={{ maxWidth: 460, margin: '48px auto' }}>
          <span className="kpp-badge" style={{ marginBottom: 8 }}>Authorized Staff Only</span>
          <h1 className="font-serif" style={{ color: 'var(--wine)', margin: '4px 0 8px' }}>
            KPP Silks ERP Sign In
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>
            Sign in with your KPP Staff credentials. Access is strictly verified against active memberships in{' '}
            <code>kpp_admin_members</code>. Customer accounts cannot access ERP operations.
          </p>

          {auth.authenticated && !auth.adminMember && (
            <div
              style={{
                padding: 12,
                borderRadius: 4,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                fontSize: 12.5,
                marginBottom: 14
              }}
            >
              Signed in as <strong>{auth.user?.email}</strong>, which does not have an active admin role.
              Ask a KPP Owner to grant your role in Settings or Neon SQL.
              <div style={{ marginTop: 8 }}>
                <button type="button" onClick={signOut} className="kpp-btn-secondary" style={{ padding: '6px 12px' }}>
                  Sign out
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleAdminSignIn} style={{ display: 'grid', gap: 12 }}>
            <label className="kpp-label">
              Staff Email
              <input
                className="kpp-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@kppsilks.com"
              />
            </label>
            <label className="kpp-label">
              Password
              <input
                className="kpp-input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {loginError && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{loginError}</div>}
            <button type="submit" disabled={submitting} className="kpp-btn">
              {submitting ? 'Authenticating...' : 'Sign In to ERP Console'}
            </button>
          </form>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: 12 }}>
            <a
              href="https://kpp-silks.moganjana711.workers.dev"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--wine)', textDecoration: 'underline' }}
            >
              &larr; Open Live Storefront
            </a>
          </div>
        </div>
      </div>
    );
  }

  const perms = new Set(auth.adminMember.permissions || []);
  const canAccess = (perm: PermissionKey) => perms.has('*') || perms.has(perm);
  const visibleNav = ADMIN_NAV.filter((item) => canAccess(item.permission));

  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: 'var(--cream)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="hide-mobile"
        style={{
          width: 256,
          flex: 'none',
          background: '#241411',
          color: '#f5ede4',
          display: 'flex',
          flexDirection: 'column',
          borderRight: '1px solid #3a241f',
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflowY: 'auto'
        }}
      >
        <div style={{ padding: '20px 18px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
          <Link href="/admin" className="font-serif" style={{ fontSize: 20, letterSpacing: '0.14em', color: '#e0c18e', display: 'block' }}>
            KPP SILKS
          </Link>
          <span style={{ fontSize: 11, color: '#baaca0' }}>Integrated ERP &amp; Store Desk</span>
        </div>

        <nav style={{ padding: '12px 10px', flex: 1, display: 'grid', gap: 4, alignContent: 'start' }}>
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 5,
                  fontSize: 13,
                  fontWeight: active ? 600 : 400,
                  background: active ? 'var(--wine)' : 'transparent',
                  color: active ? '#fff' : '#dfd2c4'
                }}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div style={{ padding: 14, borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: 12 }}>
          <div style={{ color: '#e0c18e', fontWeight: 600, marginBottom: 2 }}>
            {auth.adminMember.email}
          </div>
          <div style={{ color: '#baaca0', fontSize: 11, textTransform: 'uppercase', marginBottom: 10 }}>
            Role: {auth.adminMember.role.replace('_', ' ')}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              href="https://kpp-silks.moganjana711.workers.dev"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                flex: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '7px 8px',
                borderRadius: 4,
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#fff',
                fontSize: 11
              }}
            >
              <ExternalLink size={13} /> Store
            </a>
            <button
              type="button"
              onClick={signOut}
              style={{
                flex: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '7px 8px',
                borderRadius: 4,
                background: 'rgba(255,255,255,0.08)',
                border: 0,
                color: '#fff',
                cursor: 'pointer',
                fontSize: 11
              }}
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          style={{
            height: 60,
            background: '#fffdfa',
            borderBottom: '1px solid var(--line)',
            padding: '0 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'sticky',
            top: 0,
            zIndex: 30
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              style={{
                background: 'none',
                border: '1px solid var(--line)',
                borderRadius: 4,
                padding: 6,
                cursor: 'pointer',
                color: 'var(--wine)'
              }}
            >
              <Menu size={18} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--wine)' }}>
              <BarChart3 size={16} />
              <span>KPP Silks Operations Console</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
            <span className="kpp-badge">{auth.adminMember.role.replace('_', ' ').toUpperCase()}</span>
            <a
              href="https://kpp-silks.moganjana711.workers.dev"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--wine)', fontWeight: 600, textDecoration: 'underline' }}
            >
              Live Store &rarr;
            </a>
          </div>
        </header>

        <main style={{ padding: 'clamp(16px, 3vw, 28px)', flex: 1 }}>{children}</main>
      </div>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 999, display: 'flex' }}>
          <div
            onClick={() => setSidebarOpen(false)}
            style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)' }}
          />
          <aside
            style={{
              position: 'relative',
              width: 265,
              background: '#241411',
              color: '#fff',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span className="font-serif" style={{ color: '#e0c18e', fontSize: 18 }}>KPP ERP</span>
              <button type="button" onClick={() => setSidebarOpen(false)} style={{ background: 'none', border: 0, color: '#fff' }}>
                <X size={20} />
              </button>
            </div>
            <nav style={{ display: 'grid', gap: 6 }}>
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 10px', borderRadius: 4, color: '#f5ede4' }}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}
    </div>
  );
}
