'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, Search, ShoppingBag, ShieldCheck, User, X } from 'lucide-react';
import { formatINR } from '@/lib/format';
import { useStore } from './StoreProvider';

export function StoreHeader() {
  const { cart, cartOpen, setCartOpen, updateQty, removeFromCart, cartCount, cartSubtotal, auth } =
    useStore();
  const [mobileMenu, setMobileMenu] = useState(false);

  return (
    <>
      <header
        style={{
          height: 74,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 clamp(16px, 4vw, 56px)',
          background: '#fffdfa',
          borderBottom: '1px solid var(--line)',
          position: 'sticky',
          top: 0,
          zIndex: 40,
          gap: 16
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileMenu(true)}
            style={{
              display: 'none',
              background: 'none',
              border: 0,
              color: 'var(--wine)',
              cursor: 'pointer'
            }}
            className="mobile-menu-trigger"
          >
            <Menu size={22} />
          </button>
          <Link
            href="/"
            className="font-serif"
            style={{
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: '0.16em',
              color: 'var(--wine)',
              whiteSpace: 'nowrap'
            }}
          >
            KPP SILKS
          </Link>
        </div>

        <nav
          className="hide-mobile"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 20,
            fontSize: 11.5,
            fontWeight: 600,
            letterSpacing: '0.09em',
            textTransform: 'uppercase'
          }}
        >
          <Link href="/shop?category=Kanchipuram+silk+saree">Kanchipuram</Link>
          <Link href="/shop?category=Bridal+silks">Bridal Silks</Link>
          <Link href="/shop?category=Cotton+sarees">Cotton Sarees</Link>
          <Link href="/shop?category=Soft+silks">Soft Silks</Link>
          <Link href="/shop">All Sarees</Link>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link
            href="/shop"
            aria-label="Search sarees"
            style={{ padding: 6, display: 'inline-flex', color: 'var(--ink)' }}
          >
            <Search size={19} />
          </Link>

          <Link
            href="/account"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 10px',
              borderRadius: 4,
              border: '1px solid var(--line)',
              fontSize: 11.5,
              fontWeight: 600,
              color: auth.authenticated ? 'var(--gold)' : 'var(--ink)'
            }}
          >
            <User size={16} />
            <span className="hide-mobile">{auth.authenticated ? 'Account' : 'Sign in'}</span>
          </Link>

          {auth.adminMember && (
            <Link
              href="/admin"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '6px 10px',
                borderRadius: 4,
                background: 'var(--wine)',
                color: '#fff',
                fontSize: 11.5,
                fontWeight: 600
              }}
            >
              <ShieldCheck size={15} />
              <span>ERP Admin</span>
            </Link>
          )}

          {!auth.adminMember && (
            <Link
              href="/admin"
              className="hide-mobile"
              style={{
                fontSize: 11,
                color: 'var(--muted)',
                textDecoration: 'underline',
                whiteSpace: 'nowrap'
              }}
            >
              Staff Desk
            </Link>
          )}

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label="Open shopping bag"
            style={{
              position: 'relative',
              background: 'none',
              border: 0,
              cursor: 'pointer',
              padding: 6,
              color: 'var(--ink)'
            }}
          >
            <ShoppingBag size={20} />
            {cartCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  minWidth: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: 'var(--wine)',
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'grid',
                  placeItems: 'center'
                }}
              >
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Nav Overlay */}
      {mobileMenu && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(30, 15, 12, 0.97)',
            zIndex: 999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 18,
            color: '#fff9f0',
            padding: 24
          }}
        >
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileMenu(false)}
            style={{
              position: 'absolute',
              top: 18,
              right: 20,
              background: 'none',
              border: 0,
              color: '#f5dfbe',
              cursor: 'pointer'
            }}
          >
            <X size={28} />
          </button>
          <Link href="/" onClick={() => setMobileMenu(false)} className="font-serif" style={{ fontSize: 22 }}>
            Home
          </Link>
          <Link href="/shop" onClick={() => setMobileMenu(false)} className="font-serif" style={{ fontSize: 22 }}>
            All Sarees
          </Link>
          <Link href="/shop?category=Kanchipuram+silk+saree" onClick={() => setMobileMenu(false)}>
            Kanchipuram Silks
          </Link>
          <Link href="/shop?category=Bridal+silks" onClick={() => setMobileMenu(false)}>
            Bridal Silks
          </Link>
          <Link href="/shop?category=Cotton+sarees" onClick={() => setMobileMenu(false)}>
            Cotton Sarees
          </Link>
          <Link href="/shop?category=Soft+silks" onClick={() => setMobileMenu(false)}>
            Soft Silks
          </Link>
          <Link href="/account" onClick={() => setMobileMenu(false)}>
            My Account & Orders
          </Link>
          <Link href="/admin" onClick={() => setMobileMenu(false)} style={{ color: '#dfb87c' }}>
            Admin ERP Portal
          </Link>
        </div>
      )}

      {/* Slide-over Shopping Bag Drawer */}
      {cartOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 900,
            display: 'flex',
            justifyContent: 'flex-end'
          }}
        >
          <div
            onClick={() => setCartOpen(false)}
            style={{ position: 'absolute', inset: 0, background: 'rgba(26, 17, 16, 0.6)' }}
          />
          <aside
            style={{
              position: 'relative',
              width: 'min(440px, 100%)',
              height: '100%',
              background: '#fffdfa',
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid var(--line)',
                paddingBottom: 14,
                marginBottom: 16
              }}
            >
              <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 24 }}>
                Your Saree Bag ({cartCount})
              </h2>
              <button
                type="button"
                aria-label="Close bag"
                onClick={() => setCartOpen(false)}
                style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--ink)' }}
              >
                <X size={24} />
              </button>
            </div>

            {cart.length === 0 ? (
              <div style={{ padding: '48px 12px', textAlign: 'center', color: 'var(--muted)' }}>
                <p>Your shopping bag is currently empty.</p>
                <Link
                  href="/shop"
                  onClick={() => setCartOpen(false)}
                  className="kpp-btn"
                  style={{ marginTop: 12 }}
                >
                  Explore Handloom Sarees
                </Link>
              </div>
            ) : (
              <>
                <div style={{ flex: 1, display: 'grid', gap: 12, alignContent: 'start' }}>
                  {cart.map((entry) => (
                    <div
                      key={entry.product.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '68px 1fr auto',
                        gap: 12,
                        paddingBottom: 12,
                        borderBottom: '1px solid var(--line)',
                        alignItems: 'center'
                      }}
                    >
                      <img
                        src={entry.product.image_url || '/placeholder-saree.svg'}
                        alt={entry.product.name}
                        style={{
                          width: 68,
                          height: 88,
                          objectFit: 'cover',
                          borderRadius: 4,
                          background: '#eee5d9'
                        }}
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{entry.product.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          SKU #{entry.product.sku} &middot; {formatINR(entry.product.price_inr)}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                          <button
                            type="button"
                            onClick={() => updateQty(entry.product.id, entry.quantity - 1)}
                            className="kpp-btn-secondary"
                            style={{ padding: '2px 8px', borderRadius: 3, cursor: 'pointer' }}
                          >
                            -
                          </button>
                          <span style={{ fontSize: 12, fontWeight: 600 }}>{entry.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(entry.product.id, entry.quantity + 1)}
                            className="kpp-btn-secondary"
                            style={{ padding: '2px 8px', borderRadius: 3, cursor: 'pointer' }}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(entry.product.id)}
                            style={{
                              background: 'none',
                              border: 0,
                              color: 'var(--danger)',
                              fontSize: 11,
                              cursor: 'pointer',
                              marginLeft: 6
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, color: 'var(--wine)' }}>
                        {formatINR(Number(entry.product.price_inr) * entry.quantity)}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16, marginTop: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 16,
                      fontWeight: 700,
                      marginBottom: 6
                    }}
                  >
                    <span>Subtotal</span>
                    <span style={{ color: 'var(--wine)' }}>{formatINR(cartSubtotal)}</span>
                  </div>
                  <p style={{ margin: '0 0 14px', fontSize: 11.5, color: 'var(--muted)' }}>
                    Applicable GST is calculated at checkout based on your delivery state and configured HSN slab.
                  </p>
                  <Link
                    href="/checkout"
                    onClick={() => setCartOpen(false)}
                    className="kpp-btn"
                    style={{ width: '100%' }}
                  >
                    Proceed to Checkout &rarr;
                  </Link>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
