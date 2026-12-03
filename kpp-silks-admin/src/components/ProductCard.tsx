'use client';

import React from 'react';
import Link from 'next/link';
import { formatINR } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useStore } from './StoreProvider';

export function ProductCard({
  product,
  extraOfferDiscount = 0
}: {
  product: Product;
  extraOfferDiscount?: number;
}) {
  const { addToCart } = useStore();
  const mrp = Number(product.mrp_inr || product.price_inr || 0);
  const baseDisc = Number(product.discount_percent || 0);
  const combinedDisc = Math.min(95, baseDisc + extraOfferDiscount);
  const displayPrice =
    extraOfferDiscount > 0 && mrp > 0
      ? Math.round(mrp * (1 - combinedDisc / 100))
      : Number(product.price_inr || 0);
  const available = Math.max(0, Number(product.stock_count || 0) - Number(product.reserved_count || 0));
  const outOfStock = product.is_out_of_stock || available <= 0;

  return (
    <article
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: '#fffdfa',
        border: '1px solid #efe5d8',
        borderRadius: 6,
        overflow: 'hidden'
      }}
    >
      <Link
        href={`/product/${product.id}`}
        style={{
          position: 'relative',
          aspectRatio: '0.75',
          background: '#eee5d9',
          overflow: 'hidden',
          display: 'block'
        }}
      >
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%' }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'grid',
              placeItems: 'center',
              color: 'var(--muted)',
              fontSize: 12,
              padding: 16,
              textAlign: 'center'
            }}
          >
            Handwoven KPP Saree
          </div>
        )}
        {outOfStock && (
          <span
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              background: 'rgba(45, 37, 32, 0.88)',
              color: '#fff',
              fontSize: 10,
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: 3,
              letterSpacing: '0.06em',
              textTransform: 'uppercase'
            }}
          >
            Out of Stock
          </span>
        )}
      </Link>

      <div style={{ padding: '13px 13px 14px', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <Link href={`/product/${product.id}`}>
          <h3
            className="font-serif"
            style={{
              margin: '0 0 4px',
              fontSize: 16,
              fontWeight: 500,
              lineHeight: 1.32,
              color: 'var(--ink)'
            }}
          >
            {product.name}
          </h3>
        </Link>

        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
          {product.colour_hex && (
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: product.colour_hex,
                border: '1px solid #d5cabd',
                display: 'inline-block'
              }}
            />
          )}
          <span>
            {product.colour || 'Silk'} &middot; SKU #{product.sku}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 8px', marginBottom: 8 }}>
          <strong style={{ fontSize: 15.5, color: 'var(--wine)' }}>{formatINR(displayPrice)}</strong>
          {combinedDisc > 0 && mrp > displayPrice && (
            <>
              <del style={{ fontSize: 12, color: '#8c7d72' }}>{formatINR(mrp)}</del>
              <span className="kpp-price-off">{combinedDisc}% OFF</span>
            </>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          <span
            style={{
              fontSize: 9.5,
              letterSpacing: '0.07em',
              textTransform: 'uppercase',
              color: '#75583c',
              background: '#f6efe5',
              border: '1px solid #e7d8c4',
              padding: '3px 8px',
              borderRadius: 3,
              fontWeight: 600
            }}
          >
            {product.category}
          </span>
        </div>

        <div style={{ marginTop: 'auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => addToCart(product, 1)}
            className="kpp-btn-secondary"
            style={{
              padding: '9px 6px',
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              borderRadius: 4,
              cursor: outOfStock ? 'not-allowed' : 'pointer'
            }}
          >
            {outOfStock ? 'Sold Out' : 'Add to Bag'}
          </button>
          <Link
            href={`/product/${product.id}`}
            className="kpp-btn"
            style={{
              padding: '9px 6px',
              fontSize: 10.5,
              letterSpacing: '0.06em',
              textTransform: 'uppercase'
            }}
          >
            View Saree
          </Link>
        </div>
      </div>
    </article>
  );
}
