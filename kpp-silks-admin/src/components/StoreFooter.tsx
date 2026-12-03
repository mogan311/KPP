import React from 'react';
import Link from 'next/link';

export function StoreFooter() {
  return (
    <footer
      style={{
        background: '#241411',
        color: '#dfd2c4',
        padding: '48px 6% 24px',
        marginTop: 64
      }}
    >
      <div
        style={{
          maxWidth: 1260,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 32
        }}
      >
        <div>
          <span
            className="font-serif"
            style={{
              fontSize: 24,
              letterSpacing: '0.1em',
              color: '#e0c18e',
              display: 'block',
              marginBottom: 8
            }}
          >
            KPP SILKS
          </span>
          <p style={{ fontSize: 12.5, lineHeight: 1.8, color: '#baaca0', margin: 0 }}>
            Direct Handloom Manufacturers from Kilpattu, Arani. Pure mulberry silk &amp; handwoven sarees crafted by master weavers.
          </p>
        </div>

        <div>
          <h4
            style={{
              fontSize: 10,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#e0c18e',
              margin: '0 0 12px'
            }}
          >
            Weaves
          </h4>
          <div style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#baaca0' }}>
            <Link href="/shop?category=Kanchipuram+silk+saree">Kanchipuram Silk Sarees</Link>
            <Link href="/shop?category=Bridal+silks">Bridal Silks</Link>
            <Link href="/shop?category=Cotton+sarees">Cotton Sarees</Link>
            <Link href="/shop?category=Soft+silks">Soft Silks</Link>
          </div>
        </div>

        <div>
          <h4
            style={{
              fontSize: 10,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#e0c18e',
              margin: '0 0 12px'
            }}
          >
            Customer Care
          </h4>
          <div style={{ display: 'grid', gap: 6, fontSize: 12.5, color: '#baaca0' }}>
            <Link href="/account">My Account &amp; Orders</Link>
            <Link href="/checkout">Bag &amp; Checkout</Link>
            <Link href="/admin">Staff ERP Console</Link>
          </div>
        </div>
      </div>

      <div
        style={{
          maxWidth: 1260,
          margin: '30px auto 0',
          paddingTop: 16,
          borderTop: '1px solid rgba(255,255,255,0.12)',
          fontSize: 11,
          color: '#887970',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10
        }}
      >
        <span>&copy; {new Date().getFullYear()} KPP Silks &middot; Direct Handloom Weavers</span>
        <span>Integrated Storefront &amp; ERP Platform</span>
      </div>
    </footer>
  );
}
