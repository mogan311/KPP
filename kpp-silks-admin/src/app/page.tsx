'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { StoreFooter } from '@/components/StoreFooter';
import { StoreHeader } from '@/components/StoreHeader';
import { DEFAULT_SITE_CONFIG } from '@/lib/constants';
import type { Product, SiteConfigData } from '@/lib/types';

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfigData>(DEFAULT_SITE_CONFIG);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/storefront', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.products)) setProducts(data.products);
        if (data.siteConfig) setSiteConfig(data.siteConfig);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const top8 = products
    .filter((p) => p.show_in_top8)
    .sort((a, b) => (a.top8_order || 999) - (b.top8_order || 999))
    .slice(0, 8);

  const handloom8 = products
    .filter((p) => p.show_in_handloom8)
    .sort((a, b) => (a.handloom8_order || 999) - (b.handloom8_order || 999))
    .slice(0, 8);

  const featuredFallback = top8.length > 0 ? top8 : products.slice(0, 8);
  const offersEnabled = Boolean(siteConfig.offers?.enabled);
  const offerItems = Array.isArray(siteConfig.offers?.items) ? siteConfig.offers.items : [];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <StoreHeader />

      {/* Hero Section */}
      <section
        style={{
          position: 'relative',
          background: 'linear-gradient(135deg, #2d1318 0%, #541e29 60%, #7c3540 100%)',
          color: '#fff9f0',
          padding: 'clamp(48px, 8vw, 96px) clamp(16px, 5vw, 72px)',
          overflow: 'hidden'
        }}
      >
        {siteConfig.hero?.videoSrc ? (
          <video
            src={siteConfig.hero.videoSrc}
            poster={siteConfig.hero.poster || undefined}
            autoPlay
            muted
            loop
            playsInline
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: 0.35
            }}
          />
        ) : siteConfig.hero?.poster ? (
          <img
            src={siteConfig.hero.poster}
            alt="KPP Silks Hero"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: 0.35
            }}
          />
        ) : null}

        <div style={{ position: 'relative', maxWidth: 740 }}>
          <span
            style={{
              display: 'inline-block',
              fontSize: 10.5,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color: '#e6c58b',
              marginBottom: 12,
              fontWeight: 600
            }}
          >
            Direct From Kilpattu Master Weavers &middot; Silk Mark Heritage
          </span>
          <h1
            className="font-serif"
            style={{
              margin: '0 0 16px',
              fontSize: 'clamp(34px, 5vw, 56px)',
              lineHeight: 1.12,
              fontWeight: 500
            }}
          >
            Heirloom Handloom Silks Woven for Generations.
          </h1>
          <p style={{ margin: '0 0 26px', fontSize: 15.5, color: '#efe2d3', maxWidth: 600, lineHeight: 1.65 }}>
            Pure Kanchipuram korvai silks, bridal heirlooms, soft silks, and handwoven cotton sarees crafted on wooden pit looms.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link
              href="/shop"
              className="kpp-btn"
              style={{ background: '#e0c18e', borderColor: '#e0c18e', color: '#2b1815' }}
            >
              Explore All Sarees &rarr;
            </Link>
            <Link
              href="/shop?category=Bridal+silks"
              className="kpp-btn-secondary"
              style={{
                padding: '11px 18px',
                borderRadius: 4,
                background: 'transparent',
                color: '#fff9f0',
                border: '1px solid rgba(255,249,240,0.45)',
                fontWeight: 600
              }}
            >
              Bridal Collection
            </Link>
          </div>
        </div>
      </section>

      <main className="kpp-container" style={{ flex: 1, paddingTop: 48 }}>
        {/* Offers Banner (when enabled in Site Console) */}
        {offersEnabled && (
          <section
            style={{
              background: '#fffcf7',
              border: '1.5px solid #d4be9f',
              borderRadius: 8,
              padding: 24,
              marginBottom: 48
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
              <div>
                <span className="kpp-badge kpp-badge-danger" style={{ marginBottom: 6 }}>
                  Limited Period Offer
                </span>
                <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 28 }}>
                  {siteConfig.offers.name}
                </h2>
                <p style={{ margin: '4px 0 0', color: 'var(--muted)' }}>{siteConfig.offers.subtitle}</p>
              </div>
              <Link href="/shop?offers=true" className="kpp-btn">
                View All Offers &rarr;
              </Link>
            </div>

            {offerItems.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                  gap: 18
                }}
              >
                {offerItems.map((oi) => {
                  const prod = products.find((p) => p.id === oi.id);
                  if (!prod) return null;
                  return (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      extraOfferDiscount={Number(oi.offerDiscount || 0)}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 4 Core Categories: For the forever moments */}
        <section style={{ marginBottom: 56 }}>
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <span style={{ fontSize: 10.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#977546', fontWeight: 600 }}>
              Curated Weaves
            </span>
            <h2 className="font-serif" style={{ margin: '6px 0 0', fontSize: 34, color: 'var(--wine)' }}>
              For the forever moments
            </h2>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 18
            }}
          >
            {siteConfig.categories.map((cat) => (
              <Link
                key={cat.name}
                href={`/shop?category=${encodeURIComponent(cat.name)}`}
                style={{
                  background: '#fffdfa',
                  border: '1px solid var(--line)',
                  borderRadius: 6,
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <div style={{ height: 220, background: '#eee5d9', overflow: 'hidden' }}>
                  {cat.image ? (
                    <img
                      src={cat.image}
                      alt={cat.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
                      {cat.name}
                    </div>
                  )}
                </div>
                <div style={{ padding: 16 }}>
                  <h3 className="font-serif" style={{ margin: '0 0 4px', color: 'var(--wine)', fontSize: 20 }}>
                    {cat.name}
                  </h3>
                  <p style={{ margin: 0, color: 'var(--muted)', fontSize: 12.5 }}>{cat.subtitle}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Top 8 Showcase */}
        <section style={{ marginBottom: 56 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
            <div>
              <span style={{ fontSize: 10.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#977546', fontWeight: 600 }}>
                Top 8 Showcase
              </span>
              <h2 className="font-serif" style={{ margin: '4px 0 0', fontSize: 30, color: 'var(--wine)' }}>
                Find your story in every weave
              </h2>
            </div>
            <Link href="/shop" style={{ color: 'var(--wine)', fontWeight: 600, textDecoration: 'underline' }}>
              View full catalog &rarr;
            </Link>
          </div>

          {loading ? (
            <p style={{ color: 'var(--muted)' }}>Loading handloom collection...</p>
          ) : featuredFallback.length === 0 ? (
            <div className="kpp-card" style={{ textAlign: 'center', color: 'var(--muted)' }}>
              No published sarees in the catalog yet. Staff can add and publish sarees from the{' '}
              <Link href="/admin" style={{ color: 'var(--wine)', textDecoration: 'underline' }}>
                Admin ERP Console
              </Link>
              .
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: 20
              }}
            >
              {featuredFallback.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>

        {/* Festival Banner */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 28,
            alignItems: 'center',
            background: '#fffdfa',
            border: '1px solid var(--line)',
            borderRadius: 8,
            padding: 'clamp(20px, 4vw, 42px)',
            marginBottom: 56
          }}
        >
          <div>
            <span
              style={{
                fontSize: 10.5,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#977546',
                fontWeight: 700
              }}
            >
              {siteConfig.festival.badge}
            </span>
            <h2 className="font-serif" style={{ margin: '8px 0 12px', fontSize: 32, color: 'var(--wine)' }}>
              {siteConfig.festival.title}
            </h2>
            <p style={{ color: 'var(--muted)', lineHeight: 1.7, marginBottom: 20 }}>
              {siteConfig.festival.description}
            </p>
            <Link href={siteConfig.festival.buttonLink || '/shop?category=Bridal+silks'} className="kpp-btn">
              {siteConfig.festival.buttonText || 'Explore Festive Edit →'}
            </Link>
          </div>
          {siteConfig.festival.image && (
            <div style={{ borderRadius: 6, overflow: 'hidden', maxHeight: 360 }}>
              <img
                src={siteConfig.festival.image}
                alt={siteConfig.festival.title}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
          )}
        </section>

        {/* Handwoven Linen & Soft Silk Showcase */}
        {handloom8.length > 0 && (
          <section style={{ marginBottom: 56 }}>
            <div style={{ marginBottom: 22 }}>
              <span style={{ fontSize: 10.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#977546', fontWeight: 600 }}>
                {siteConfig.handloomSection.kicker}
              </span>
              <h2 className="font-serif" style={{ margin: '4px 0 0', fontSize: 30, color: 'var(--wine)' }}>
                {siteConfig.handloomSection.title}
              </h2>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: 20
              }}
            >
              {handloom8.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}

        {/* Craft Story */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 28,
            alignItems: 'center',
            background: '#faf5ee',
            border: '1px solid var(--line)',
            borderRadius: 8,
            padding: 'clamp(20px, 4vw, 42px)'
          }}
        >
          <div>
            <span style={{ fontSize: 10.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#977546', fontWeight: 700 }}>
              Kilpattu Handloom Craft
            </span>
            <h2 className="font-serif" style={{ margin: '8px 0 12px', fontSize: 30, color: 'var(--wine)', whiteSpace: 'pre-line' }}>
              {siteConfig.craft.title}
            </h2>
            <p style={{ color: 'var(--muted)', lineHeight: 1.75 }}>{siteConfig.craft.description}</p>
          </div>
          {(siteConfig.craft.videoSrc || siteConfig.craft.poster) && (
            <div style={{ borderRadius: 6, overflow: 'hidden', maxHeight: 340, background: '#241411' }}>
              {siteConfig.craft.videoSrc ? (
                <video
                  src={siteConfig.craft.videoSrc}
                  poster={siteConfig.craft.poster || undefined}
                  controls
                  muted
                  playsInline
                  style={{ width: '100%', maxHeight: 340, objectFit: 'cover' }}
                />
              ) : (
                <img
                  src={siteConfig.craft.poster}
                  alt="KPP Craft Heritage"
                  style={{ width: '100%', maxHeight: 340, objectFit: 'cover' }}
                />
              )}
            </div>
          )}
        </section>
      </main>

      <StoreFooter />
    </div>
  );
}
