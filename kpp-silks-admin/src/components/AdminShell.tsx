'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  Boxes,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  ChevronUp,
  ExternalLink,
  Factory,
  FileSpreadsheet,
  Globe,
  Layers,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Receipt,
  Search,
  Settings,
  ShoppingCart,
  Sparkles,
  Sun,
  X
} from 'lucide-react';
import type { PermissionKey } from '@/lib/types';
import { PasswordInput } from './PasswordInput';
import { useStore } from './StoreProvider';

interface NavItem {
  label: string;
  href: string;
  permission: PermissionKey;
  icon: React.ComponentType<{ size?: number }>;
  section: 'main' | 'operations' | 'finance' | 'system';
  dotColor?: string;
}

interface FloatingTooltipState {
  text: string;
  top: number;
  left: number;
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/admin', permission: 'dashboard:read', icon: LayoutDashboard, section: 'main' },
  { label: 'Orders', href: '/admin/orders', permission: 'orders:read', icon: ShoppingCart, section: 'main', dotColor: '#f3cf7a' },
  { label: 'Catalog', href: '/admin/catalog', permission: 'catalog:read', icon: Package, section: 'main' },
  { label: 'Billing / POS', href: '/admin/pos', permission: 'billing:pos', icon: Receipt, section: 'main' },
  { label: 'Raw Materials', href: '/admin/raw-materials', permission: 'inventory:read', icon: Boxes, section: 'operations', dotColor: '#f3cf7a' },
  { label: 'Workers & Loom', href: '/admin/workers', permission: 'production:read', icon: Factory, section: 'operations', dotColor: '#fda4af' },
  { label: 'Site Console', href: '/admin/site-console', permission: 'site:read', icon: Globe, section: 'operations', dotColor: '#34d399' },
  { label: 'Sales Ledger', href: '/admin/sales-ledger', permission: 'billing:read', icon: BookOpen, section: 'finance', dotColor: '#38bdf8' },
  { label: 'GST Reports', href: '/admin/reports', permission: 'accounting:read', icon: FileSpreadsheet, section: 'finance', dotColor: '#f5c76e' },
  { label: 'Monthly Close', href: '/admin/monthly-close', permission: 'accounting:read', icon: CalendarCheck, section: 'finance', dotColor: '#e9d5ff' },
  { label: 'Settings', href: '/admin/settings', permission: 'dashboard:read', icon: Settings, section: 'system' }
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { auth, refreshAuth, signOut } = useStore();

  const [mobileNavStage, setMobileNavStage] = useState<'closed' | 'rail' | 'full'>('closed');
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [toolQuery, setToolQuery] = useState('');
  const [opsGroupOpen, setOpsGroupOpen] = useState(true);
  const [financeGroupOpen, setFinanceGroupOpen] = useState(true);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pendingOrdersCount, setPendingOrdersCount] = useState<number | null>(null);
  const [railTooltip, setRailTooltip] = useState<FloatingTooltipState | null>(null);

  const desktopSearchRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchRef = useRef<HTMLInputElement | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    try {
      const savedCollapse = localStorage.getItem('kpp-erp-sidebar-collapsed');
      if (savedCollapse === '1') setDesktopCollapsed(true);
      const savedNight = localStorage.getItem('kpp-erp-night-mode');
      if (savedNight === '1') setNightMode(true);
    } catch {
      // ignore storage failures
    }
  }, []);

  useEffect(() => {
    setRailTooltip(null);
  }, [pathname, desktopCollapsed, mobileNavStage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth <= 768) {
          setMobileNavStage('full');
          setTimeout(() => mobileSearchRef.current?.focus(), 60);
        } else {
          setDesktopCollapsed(false);
          setTimeout(() => desktopSearchRef.current?.focus(), 60);
        }
      } else if (e.key === 'Escape' && mobileNavStage !== 'closed') {
        setMobileNavStage(mobileNavStage === 'full' ? 'rail' : 'closed');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavStage]);

  useEffect(() => {
    if (!auth.authenticated || !auth.adminMember) return;
    const perms = new Set(auth.adminMember.permissions || []);
    if (!perms.has('*') && !perms.has('dashboard:read')) return;

    let cancelled = false;
    fetch('/api/admin/dashboard', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.orders && typeof data.orders.pending === 'number') {
          setPendingOrdersCount(data.orders.pending);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [auth.authenticated, auth.adminMember]);

  const showFloatingTooltip = useCallback((target: HTMLElement, text: string) => {
    if (typeof window === 'undefined') return;
    const canHover = window.matchMedia?.('(hover: hover)')?.matches ?? true;
    if (!canHover) return;
    const rect = target.getBoundingClientRect();
    setRailTooltip({
      text,
      top: rect.top + rect.height / 2,
      left: rect.right + 12
    });
  }, []);

  const hideFloatingTooltip = useCallback(() => {
    setRailTooltip(null);
  }, []);

  const toggleDesktopCollapsed = () => {
    setRailTooltip(null);
    setDesktopCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kpp-erp-sidebar-collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleNightMode = () => {
    setNightMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kpp-erp-night-mode', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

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

  const perms = useMemo(
    () => new Set(auth.adminMember?.permissions || []),
    [auth.adminMember]
  );

  const visibleNav = useMemo(() => {
    const canAccess = (perm: PermissionKey) => perms.has('*') || perms.has(perm);
    const permitted = ADMIN_NAV.filter((item) => canAccess(item.permission));
    const q = toolQuery.trim().toLowerCase();
    if (!q) return permitted;
    return permitted.filter(
      (item) => item.label.toLowerCase().includes(q) || item.href.toLowerCase().includes(q)
    );
  }, [perms, toolQuery]);

  if (auth.loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
        Verifying KPP Staff Session...
      </div>
    );
  }

  if (!auth.authenticated || !auth.adminMember) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--cream)', padding: 'clamp(14px, 4vw, 24px)' }}>
        <div className="kpp-card" style={{ maxWidth: 460, margin: 'clamp(16px, 5vw, 48px) auto' }}>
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
              <PasswordInput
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

  const isRouteActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

  const activeNavLabel = ADMIN_NAV.find((item) => isRouteActive(item.href))?.label ?? 'Operations Console';
  const mainItems = visibleNav.filter((i) => i.section === 'main');
  const opsItems = visibleNav.filter((i) => i.section === 'operations');
  const financeItems = visibleNav.filter((i) => i.section === 'finance');
  const systemItems = visibleNav.filter((i) => i.section === 'system');
  const staffName = auth.adminMember.full_name || auth.adminMember.email.split('@')[0];
  const staffInitial = (staffName || 'K').trim().charAt(0).toUpperCase();
  const roleLabel = auth.adminMember.role.replace('_', ' ');

  const renderSidebar = (opts: {
    collapsed: boolean;
    onLogoClick: () => void;
    onExpandFromRail: () => void;
    onCenterArrowClick: () => void;
    closeOnNavigate: boolean;
    inputRef: React.RefObject<HTMLInputElement | null>;
    logoTooltipText?: string;
    hideBrandRow?: boolean;
  }) => {
    const {
      collapsed,
      onLogoClick,
      onExpandFromRail,
      onCenterArrowClick,
      closeOnNavigate,
      inputRef,
      logoTooltipText,
      hideBrandRow
    } = opts;

    const handleNavClick = () => {
      setRailTooltip(null);
      if (closeOnNavigate) {
        setMobileNavStage('closed');
      }
    };

    const tooltipHandlers = (text: string) =>
      collapsed
        ? {
            onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showFloatingTooltip(e.currentTarget, text),
            onMouseLeave: hideFloatingTooltip,
            onFocus: (e: React.FocusEvent<HTMLElement>) => showFloatingTooltip(e.currentTarget, text),
            onBlur: hideFloatingTooltip
          }
        : {};

    return (
      <aside className={`glass-sidebar ${collapsed ? 'is-collapsed' : ''}`} aria-label="KPP ERP Navigation">
        {/* Center-Length Arrow Mark (> / <) to expand full sidebar or collapse back to rail */}
        <button
          type="button"
          className="glass-center-arrow"
          onClick={() => {
            setRailTooltip(null);
            onCenterArrowClick();
          }}
          aria-label={collapsed ? 'Expand full sidebar' : 'Collapse sidebar to slim rail'}
          {...tooltipHandlers('Expand full menu')}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>

        <div className="glass-sidebar-inner">
          {/* Brand Header */}
          {!hideBrandRow && (
            <div className="glass-brand-row">
              <button
                type="button"
                onClick={() => {
                  setRailTooltip(null);
                  onLogoClick();
                }}
                className="glass-logo-toggle"
                aria-label={logoTooltipText || (collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
                {...tooltipHandlers(logoTooltipText || 'Expand')}
              >
                <span className="glass-brand-badge">
                  <img
                    src="/kpp-logo.png"
                    alt="KPP Silks"
                    className="glass-brand-logo-img"
                  />
                </span>
                {!collapsed && (
                  <span className="glass-logo-tooltip">Collapse</span>
                )}
              </button>
              {!collapsed && (
                <Link href="/admin" onClick={handleNavClick} className="glass-brand-text">
                  <span className="glass-brand-name">KPP Silks</span>
                  <span className="glass-brand-sub">ERP &amp; Loom Workspace</span>
                </Link>
              )}
            </div>
          )}

          {/* Search Bar (Expanded) / Search Icon (Collapsed) */}
          {collapsed ? (
            <button
              type="button"
              className="glass-rail-icon-btn"
              onClick={() => {
                setRailTooltip(null);
                onExpandFromRail();
                setTimeout(() => inputRef.current?.focus(), 90);
              }}
              aria-label="Search tools"
              style={{ marginBottom: 4 }}
              {...tooltipHandlers('Search tools')}
            >
              <Search size={17} />
            </button>
          ) : (
            <div className="glass-search-box">
              <Search size={14} style={{ color: 'rgba(235, 224, 212, 0.65)', flex: 'none' }} />
              <input
                ref={inputRef}
                type="search"
                className="glass-search-input"
                placeholder="Search tools"
                value={toolQuery}
                onChange={(e) => setToolQuery(e.target.value)}
                aria-label="Search ERP tools"
              />
              {toolQuery ? (
                <button
                  type="button"
                  onClick={() => setToolQuery('')}
                  aria-label="Clear search"
                  style={{
                    background: 'none',
                    border: 0,
                    color: 'rgba(235,224,212,0.75)',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'inline-flex'
                  }}
                >
                  <X size={13} />
                </button>
              ) : (
                <span className="glass-kbd">&#8984;K</span>
              )}
            </div>
          )}

          {/* Navigation Content */}
          <nav className="glass-nav-scroll" onScroll={hideFloatingTooltip}>
            {collapsed ? (
              <>
                <div className="glass-divider" />
                {mainItems.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.href);
                  const showDot =
                    item.dotColor && (item.href !== '/admin/orders' || (pendingOrdersCount ?? 0) > 0);
                  const tip =
                    item.href === '/admin/orders' && pendingOrdersCount !== null
                      ? `${item.label} (${pendingOrdersCount})`
                      : item.label;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={handleNavClick}
                      className={`glass-rail-icon-btn ${active ? 'is-active' : ''}`}
                      aria-label={item.label}
                      {...tooltipHandlers(tip)}
                    >
                      <Icon size={17} />
                      {showDot && (
                        <span className="glass-rail-dot" style={{ background: item.dotColor }} />
                      )}
                    </Link>
                  );
                })}

                {(opsItems.length > 0 || financeItems.length > 0) && <div className="glass-divider" />}

                {[...opsItems, ...financeItems].map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={handleNavClick}
                      className={`glass-rail-icon-btn ${active ? 'is-active' : ''}`}
                      aria-label={item.label}
                      {...tooltipHandlers(item.label)}
                    >
                      <Icon size={17} />
                      {item.dotColor && (
                        <span className="glass-rail-dot" style={{ background: item.dotColor }} />
                      )}
                    </Link>
                  );
                })}

                {systemItems.length > 0 && <div className="glass-divider" />}
                {systemItems.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={handleNavClick}
                      className={`glass-rail-icon-btn ${active ? 'is-active' : ''}`}
                      aria-label={item.label}
                      {...tooltipHandlers(item.label)}
                    >
                      <Icon size={17} />
                    </Link>
                  );
                })}
              </>
            ) : (
              <>
                {mainItems.length > 0 && <div className="glass-section-label">Main</div>}
                {mainItems.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={handleNavClick}
                      className={`glass-nav-item ${active ? 'is-active' : ''}`}
                    >
                      <span className="glass-nav-left">
                        <Icon size={16} />
                        <span>{item.label}</span>
                      </span>
                      {item.href === '/admin/orders' && pendingOrdersCount !== null && (
                        <span className={`glass-pill-badge ${pendingOrdersCount > 0 ? 'is-lime' : ''}`}>
                          {pendingOrdersCount}
                        </span>
                      )}
                      {item.href === '/admin/pos' && (
                        <Sparkles size={13} style={{ color: '#e2c07d', flex: 'none' }} />
                      )}
                    </Link>
                  );
                })}

                {(opsItems.length > 0 || financeItems.length > 0 || systemItems.length > 0) && (
                  <div className="glass-section-label" style={{ marginTop: 6 }}>
                    Workspace
                  </div>
                )}

                {/* Collapsible Tree: Operations */}
                {opsItems.length > 0 && (
                  <div>
                    <button
                      type="button"
                      className="glass-nav-item"
                      onClick={() => setOpsGroupOpen((v) => !v)}
                    >
                      <span className="glass-nav-left">
                        <Layers size={16} />
                        <span>Operations</span>
                      </span>
                      {opsGroupOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                    {opsGroupOpen && (
                      <div className="glass-tree-list">
                        {opsItems.map((item) => {
                          const active = isRouteActive(item.href);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={handleNavClick}
                              className={`glass-tree-item ${active ? 'is-active' : ''}`}
                            >
                              <span
                                className="glass-dot-inline"
                                style={{ background: item.dotColor || '#ebc26b' }}
                              />
                              <span>{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Collapsible Tree: Finance & GST */}
                {financeItems.length > 0 && (
                  <div>
                    <button
                      type="button"
                      className="glass-nav-item"
                      onClick={() => setFinanceGroupOpen((v) => !v)}
                    >
                      <span className="glass-nav-left">
                        <FileSpreadsheet size={16} />
                        <span>Finance &amp; GST</span>
                      </span>
                      {financeGroupOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                    {financeGroupOpen && (
                      <div className="glass-tree-list">
                        {financeItems.map((item) => {
                          const active = isRouteActive(item.href);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={handleNavClick}
                              className={`glass-tree-item ${active ? 'is-active' : ''}`}
                            >
                              <span
                                className="glass-dot-inline"
                                style={{ background: item.dotColor || '#e2c07d' }}
                              />
                              <span>{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {systemItems.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={handleNavClick}
                      className={`glass-nav-item ${active ? 'is-active' : ''}`}
                    >
                      <span className="glass-nav-left">
                        <Icon size={16} />
                        <span>{item.label}</span>
                      </span>
                    </Link>
                  );
                })}

                {visibleNav.length === 0 && (
                  <div style={{ padding: '12px 10px', fontSize: 12, color: 'rgba(235,224,212,0.58)' }}>
                    No tools matching &ldquo;{toolQuery}&rdquo;
                  </div>
                )}
              </>
            )}
          </nav>

          {/* Footer: Night mode + Profile Card */}
          <div className="glass-footer">
            {collapsed ? (
              <>
                <button
                  type="button"
                  className="glass-rail-icon-btn"
                  onClick={toggleNightMode}
                  aria-label="Toggle night mode"
                  {...tooltipHandlers(nightMode ? 'Day mode' : 'Night mode')}
                >
                  {nightMode ? <Moon size={16} /> : <Sun size={16} />}
                </button>
                <button
                  type="button"
                  className="glass-rail-icon-btn"
                  onClick={() => {
                    setRailTooltip(null);
                    onExpandFromRail();
                    setProfileMenuOpen(true);
                  }}
                  aria-label="Staff account menu"
                  {...tooltipHandlers(staffName)}
                >
                  <span className="glass-avatar" style={{ width: 30, height: 30 }}>
                    {staffInitial}
                    <span className="glass-online-dot" />
                  </span>
                </button>
              </>
            ) : (
              <>
                <div className="glass-toggle-row">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {nightMode ? <Moon size={15} /> : <Sun size={15} />}
                    <span>Night mode</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={nightMode}
                    aria-label="Toggle night mode"
                    className={`glass-switch ${nightMode ? 'is-on' : ''}`}
                    onClick={toggleNightMode}
                  >
                    <span className="glass-switch-thumb" />
                  </button>
                </div>

                <button
                  type="button"
                  className="glass-profile-btn"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-expanded={profileMenuOpen}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span className="glass-avatar">
                      {staffInitial}
                      <span className="glass-online-dot" />
                    </span>
                    <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: '#fffaf2',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {staffName}
                      </span>
                      <span
                        style={{
                          fontSize: 10.5,
                          color: 'rgba(235, 224, 212, 0.65)',
                          textTransform: 'capitalize',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        @{roleLabel}
                      </span>
                    </span>
                  </span>
                  <ChevronsUpDown size={14} style={{ color: 'rgba(235,224,212,0.6)', flex: 'none' }} />
                </button>

                {profileMenuOpen && (
                  <div className="glass-profile-menu">
                    <a
                      href="https://kpp-silks.moganjana711.workers.dev"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-profile-action"
                    >
                      <ExternalLink size={12} /> Store
                    </a>
                    <button type="button" onClick={signOut} className="glass-profile-action">
                      <LogOut size={12} /> Sign out
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </aside>
    );
  };

  return (
    <div className={`erp-shell ${nightMode ? 'erp-night' : ''}`}>
      {/* Desktop Persistent Floating Glass Sidebar */}
      <div className="erp-desktop-sidebar-wrap hide-mobile">
        {renderSidebar({
          collapsed: desktopCollapsed,
          onLogoClick: toggleDesktopCollapsed,
          onExpandFromRail: () => setDesktopCollapsed(false),
          onCenterArrowClick: toggleDesktopCollapsed,
          closeOnNavigate: false,
          inputRef: desktopSearchRef
        })}
      </div>

      {/* Mobile Slim Glass Icon Rail (Appears smoothly right below topbar when clicking KPP Logo) */}
      <div className={`erp-mobile-rail-dock ${mobileNavStage !== 'rail' ? 'is-hidden' : ''}`}>
        {renderSidebar({
          collapsed: true,
          onLogoClick: () => setMobileNavStage('closed'),
          onExpandFromRail: () => setMobileNavStage('full'),
          onCenterArrowClick: () => setMobileNavStage('full'),
          closeOnNavigate: false,
          inputRef: mobileSearchRef,
          hideBrandRow: true
        })}
      </div>

      {/* Main Content Area */}
      <div className={`erp-body ${mobileNavStage === 'rail' ? 'has-mobile-rail' : ''}`}>
        <header className="erp-topbar">
          <div className="erp-topbar-left">
            {/* Mobile Only: Pure borderless KPP Silks Logo anchored in top-left */}
            <button
              type="button"
              className="erp-mobile-logo-trigger"
              onClick={() =>
                setMobileNavStage((prev) => (prev === 'rail' ? 'closed' : 'rail'))
              }
              aria-label={mobileNavStage === 'rail' ? 'Close side navigation rail' : 'Open side navigation rail'}
              aria-expanded={mobileNavStage !== 'closed'}
            >
              <span className="erp-mobile-logo-badge">
                <img
                  src="/kpp-logo.png"
                  alt="KPP Silks"
                  className="erp-mobile-logo-img"
                />
              </span>
            </button>
            <div className="erp-topbar-title">
              <BarChart3 size={16} className="hide-mobile" style={{ flex: 'none' }} />
              <span className="hide-mobile">KPP Silks &middot; {activeNavLabel}</span>
              <span className="erp-mobile-only-text">{activeNavLabel}</span>
            </div>
          </div>

          <div className="erp-topbar-right">
            <span className="kpp-badge erp-topbar-role-badge">
              {roleLabel.toUpperCase()}
            </span>
            <a
              href="https://kpp-silks.moganjana711.workers.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="erp-store-link"
            >
              <span>Live Store</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </header>

        <main className="erp-main">{children}</main>
      </div>

      {/* Mobile Expanded Full Glass Drawer Overlay (Appears when clicking center arrow > on slim rail) */}
      {mobileNavStage === 'full' && (
        <div className="erp-mobile-overlay">
          <div className="erp-mobile-scrim" onClick={() => setMobileNavStage('closed')} />
          <div className="erp-mobile-dock">
            {renderSidebar({
              collapsed: false,
              onLogoClick: () => setMobileNavStage('rail'),
              onExpandFromRail: () => setMobileNavStage('full'),
              onCenterArrowClick: () => setMobileNavStage('rail'),
              closeOnNavigate: true,
              inputRef: mobileSearchRef
            })}
          </div>
          <button
            type="button"
            className="erp-mobile-close-chip"
            onClick={() => setMobileNavStage('closed')}
            aria-label="Close navigation drawer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Non-clipped Fixed Floating Tooltip for Collapsed Icon Rail */}
      {railTooltip && (
        <div
          className="glass-floating-tooltip"
          role="tooltip"
          style={{ top: railTooltip.top, left: railTooltip.left }}
        >
          {railTooltip.text}
        </div>
      )}
    </div>
  );
}
