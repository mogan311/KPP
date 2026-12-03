'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { StoreFooter } from '@/components/StoreFooter';
import { StoreHeader } from '@/components/StoreHeader';
import { useStore } from '@/components/StoreProvider';
import { formatINR } from '@/lib/format';
import type { Product } from '@/lib/types';

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { addToCart } = useStore();
  const [product, setProduct] = useState<Product | null>(null);
  const [activeImage, setActiveImage] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/storefront', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const found = (data.products ?? []).find((p: Product) => p.id === id || p.slug === id);
        if (found) {
          setProduct(found);
          setActiveImage(found.image_url || found.image_urls?.[0] || '');
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <StoreHeader />
        <main className="kpp-container" style={{ flex: 1, paddingTop: 48 }}>
          Loading saree details...
        </main>
        <StoreFooter />
      </div>
    );
  }

  if (!product) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <StoreHeader />
        <main className="kpp-container" style={{ flex: 1, paddingTop: 48 }}>
          <div className="kpp-card" style={{ textAlign: 'center' }}>
            <h1 className="font-serif" style={{ color: 'var(--wine)' }}>Saree Not Found</h1>
            <Link href="/shop" className="kpp-btn">Back to Catalog</Link>
          </div>
        </main>
        <StoreFooter />
      </div>
    );
  }

  const gallery = Array.from(
    new Set([
      ...(Array.isArray(product.image_urls) ? product.image_urls : []),
      ...(product.image_url ? [product.image_url] : []),
      ...(product.blouse_image_url ? [product.blouse_image_url] : [])
    ].filter(Boolean))
  );

  const mrp = Number(product.mrp_inr || product.price_inr || 0);
  const selling = Number(product.price_inr || 0);
  const disc = Number(product.discount_percent || 0);
  const available = Math.max(0, Number(product.stock_count || 0) - Number(product.reserved_count || 0));
  const outOfStock = product.is_out_of_stock || available <= 0;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <StoreHeader />

      <main className="kpp-container" style={{ flex: 1, paddingTop: 28 }}>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 18 }}>
          <Link href="/">Home</Link> / <Link href="/shop">Sarees</Link> /{' '}
          <Link href={`/shop?category=${encodeURIComponent(product.category)}`}>{product.category}</Link> /{' '}
          <span>SKU #{product.sku}</span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
            gap: 36,
            alignItems: 'start'
          }}
        >
          {/* Gallery */}
          <div>
            <div
              style={{
                position: 'relative',
                aspectRatio: '0.78',
                background: '#eee5d9',
                borderRadius: 6,
                overflow: 'hidden',
                border: '1px solid var(--line)'
              }}
            >
              {activeImage ? (
                <img
                  src={activeImage}
                  alt={product.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
                  No image uploaded
                </div>
              )}
              {product.blouse_image_url && activeImage === product.blouse_image_url && (
                <span
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    background: 'var(--wine)',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: 4,
                    letterSpacing: '0.08em'
                  }}
                >
                  BLOUSE
                </span>
              )}
            </div>

            {gallery.length > 1 && (
              <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                {gallery.map((imgUrl, idx) => {
                  const isBlouse = product.blouse_image_url === imgUrl;
                  return (
                    <button
                      key={imgUrl + idx}
                      type="button"
                      onClick={() => setActiveImage(imgUrl)}
                      style={{
                        position: 'relative',
                        width: 72,
                        height: 92,
                        padding: 0,
                        borderRadius: 4,
                        overflow: 'hidden',
                        border: activeImage === imgUrl ? '2px solid var(--wine)' : '1px solid var(--line)',
                        cursor: 'pointer'
                      }}
                    >
                      <img src={imgUrl} alt={`View ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      {isBlouse && (
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 2,
                            left: 2,
                            right: 2,
                            background: 'rgba(84,30,41,0.9)',
                            color: '#fff',
                            fontSize: 9,
                            fontWeight: 700,
                            padding: '1px 2px',
                            textAlign: 'center'
                          }}
                        >
                          BLOUSE
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="kpp-card">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className="kpp-badge">{product.saree_type}</span>
              <span className="kpp-badge">{product.category}</span>
              <span className={`kpp-badge ${outOfStock ? 'kpp-badge-danger' : 'kpp-badge-success'}`}>
                {outOfStock ? 'Out of Stock' : `${available} in stock`}
              </span>
            </div>

            <h1 className="font-serif" style={{ margin: '6px 0 10px', fontSize: 'clamp(26px, 3vw, 38px)', color: 'var(--wine)' }}>
              {product.name}
            </h1>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
              <strong style={{ fontSize: 28, color: 'var(--wine)' }}>{formatINR(selling)}</strong>
              {disc > 0 && mrp > selling && (
                <>
                  <del style={{ fontSize: 16, color: 'var(--muted)' }}>{formatINR(mrp)}</del>
                  <span className="kpp-price-off">{disc}% OFF &middot; Save {formatINR(mrp - selling)}</span>
                </>
              )}
            </div>
            <p style={{ margin: '0 0 18px', fontSize: 12, color: 'var(--muted)' }}>
              SKU #{product.sku} &middot; HSN {product.hsn_code} &middot; Applicable GST calculated at checkout
            </p>

            <p style={{ lineHeight: 1.7, color: 'var(--ink)', marginBottom: 20 }}>{product.description}</p>

            {/* Colour */}
            {product.colour && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0', borderTop: '1px solid var(--line)' }}>
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: product.colour_hex || '#8b3154',
                    border: '1px solid #d5cabd'
                  }}
                />
                <span>
                  Colour: <strong>{product.colour}</strong>
                </span>
              </div>
            )}

            {/* Specs */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 10,
                margin: '16px 0'
              }}
            >
              <div style={{ background: '#faf5ee', padding: 10, borderRadius: 4, border: '1px solid #ebe0d2' }}>
                <small style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', color: 'var(--muted)' }}>Material</small>
                <strong>{product.material || 'Pure Silk'}</strong>
              </div>
              <div style={{ background: '#faf5ee', padding: 10, borderRadius: 4, border: '1px solid #ebe0d2' }}>
                <small style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', color: 'var(--muted)' }}>Weave</small>
                <strong>{product.weave || 'Handloom'}</strong>
              </div>
              <div style={{ background: '#faf5ee', padding: 10, borderRadius: 4, border: '1px solid #ebe0d2' }}>
                <small style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', color: 'var(--muted)' }}>Length</small>
                <strong>{product.saree_length || '6.3 metres'}</strong>
              </div>
              <div style={{ background: '#faf5ee', padding: 10, borderRadius: 4, border: '1px solid #ebe0d2' }}>
                <small style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', color: 'var(--muted)' }}>Blouse</small>
                <strong>{product.blouse_details || 'Unstitched blouse piece'}</strong>
              </div>
            </div>

            {product.care_instructions && (
              <p style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6, marginBottom: 20 }}>
                <strong>Care &amp; Notes:</strong> {product.care_instructions}
              </p>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => addToCart(product, 1)}
                className="kpp-btn-secondary"
                style={{ padding: 14, borderRadius: 4, fontWeight: 700, cursor: outOfStock ? 'not-allowed' : 'pointer' }}
              >
                {outOfStock ? 'Out of Stock' : 'Add to Bag'}
              </button>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  addToCart(product, 1);
                  router.push('/checkout');
                }}
                className="kpp-btn"
                style={{ padding: 14 }}
              >
                Buy Now &rarr;
              </button>
            </div>
          </div>
        </div>
      </main>

      <StoreFooter />
    </div>
  );
}
