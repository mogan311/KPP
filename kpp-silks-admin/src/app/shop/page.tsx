'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ProductCard } from '@/components/ProductCard';
import { StoreFooter } from '@/components/StoreFooter';
import { StoreHeader } from '@/components/StoreHeader';
import { CANONICAL_CATEGORIES, CANONICAL_COLLECTIONS, DEFAULT_SITE_CONFIG } from '@/lib/constants';
import type { ColorSwatch, Product, SiteConfigData } from '@/lib/types';

function ShopCatalogInner() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category') || '';
  const initialCollection = searchParams.get('collection') || '';
  const offersOnly = searchParams.get('offers') === 'true';

  const [products, setProducts] = useState<Product[]>([]);
  const [colors, setColors] = useState<ColorSwatch[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfigData>(DEFAULT_SITE_CONFIG);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedCollection, setSelectedCollection] = useState(initialCollection);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  useEffect(() => {
    setSelectedCategory(searchParams.get('category') || '');
    setSelectedCollection(searchParams.get('collection') || '');
  }, [searchParams]);

  useEffect(() => {
    fetch('/api/storefront', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setProducts(data.products ?? []);
        setColors(data.colors ?? []);
        if (data.siteConfig) setSiteConfig(data.siteConfig);
      })
      .finally(() => setLoading(false));
  }, []);

  const offerMap = useMemo(() => {
    const map = new Map<string, number>();
    if (siteConfig.offers?.enabled && Array.isArray(siteConfig.offers.items)) {
      siteConfig.offers.items.forEach((item) => map.set(item.id, Number(item.offerDiscount || 0)));
    }
    return map;
  }, [siteConfig]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minP = minPrice ? Number(minPrice) : null;
    const maxP = maxPrice ? Number(maxPrice) : null;

    const list = products.filter((p) => {
      if (offersOnly && !offerMap.has(p.id)) return false;
      if (selectedCategory && p.category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (selectedCollection) {
        const cols = Array.isArray(p.collections) ? p.collections : [p.collection_name || ''];
        if (!cols.some((c) => c.toLowerCase() === selectedCollection.toLowerCase())) {
          return false;
        }
      }
      if (selectedColors.length > 0) {
        const pCol = (p.colour || '').toLowerCase();
        if (!selectedColors.some((sc) => sc.toLowerCase() === pCol)) return false;
      }
      const price = Number(p.price_inr || 0);
      if (minP !== null && price < minP) return false;
      if (maxP !== null && price > maxP) return false;
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.colour || ''} ${p.category} ${p.weave || ''} ${p.material || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => Number(a.price_inr) - Number(b.price_inr));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.price_inr) - Number(a.price_inr));
    }
    return list;
  }, [products, search, selectedCategory, selectedCollection, selectedColors, minPrice, maxPrice, sortBy, offersOnly, offerMap]);

  const toggleColor = (name: string) => {
    setSelectedColors((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name]
    );
  };

  return (
    <main className="kpp-container" style={{ flex: 1, paddingTop: 28 }}>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <span style={{ fontSize: 10.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#977546', fontWeight: 600 }}>
          KPP Handloom Catalog
        </span>
        <h1 className="font-serif" style={{ margin: '6px 0 8px', fontSize: 'clamp(28px, 4vw, 42px)', color: 'var(--wine)' }}>
          {offersOnly ? siteConfig.offers.name : selectedCategory || selectedCollection || 'All Handwoven Sarees'}
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)' }}>
          Showing {filtered.length} authentic saree{filtered.length === 1 ? '' : 's'}
        </p>
      </div>

      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBlock: '1px solid var(--line)',
          padding: '12px 0',
          marginBottom: 24
        }}
      >
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search saree name, SKU, colour, or weave..."
          className="kpp-input"
          style={{ maxWidth: 360 }}
        />

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="kpp-select"
            style={{ width: 'auto' }}
          >
            <option value="">All Categories (4 Weaves)</option>
            {CANONICAL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={selectedCollection}
            onChange={(e) => setSelectedCollection(e.target.value)}
            className="kpp-select"
            style={{ width: 'auto' }}
          >
            <option value="">All Collections</option>
            {CANONICAL_COLLECTIONS.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="kpp-select"
            style={{ width: 'auto' }}
          >
            <option value="newest">Newest Arrivals</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(210px, 245px) minmax(0, 1fr)',
          gap: 28,
          alignItems: 'start'
        }}
        className="shop-layout-grid"
      >
        {/* Filter Sidebar */}
        <aside className="kpp-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <strong className="font-serif" style={{ fontSize: 18, color: 'var(--wine)' }}>
              Filters
            </strong>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCategory('');
                setSelectedCollection('');
                setSelectedColors([]);
                setMinPrice('');
                setMaxPrice('');
              }}
              style={{
                background: 'none',
                border: 0,
                color: 'var(--muted)',
                textDecoration: 'underline',
                fontSize: 11.5,
                cursor: 'pointer'
              }}
            >
              Reset
            </button>
          </div>

          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14, marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
              Price Range (INR)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input
                type="number"
                placeholder="Min"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="kpp-input"
              />
              <input
                type="number"
                placeholder="Max"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="kpp-input"
              />
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
              Colour Swatches
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
              {colors.map((c) => {
                const checked = selectedColors.includes(c.name);
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => toggleColor(c.name)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '4px 6px',
                      borderRadius: 4,
                      border: checked ? '1.5px solid var(--wine)' : '1px solid transparent',
                      background: checked ? '#fdf4f5' : 'transparent',
                      cursor: 'pointer',
                      fontSize: 11.5,
                      textAlign: 'left'
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 3,
                        background: c.hex,
                        border: '1px solid #d5cabd',
                        flex: 'none'
                      }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Product Grid */}
        <section>
          {loading ? (
            <p style={{ color: 'var(--muted)' }}>Loading sarees...</p>
          ) : filtered.length === 0 ? (
            <div className="kpp-card" style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
              No sarees match your current filters.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))',
                gap: 18
              }}
            >
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} extraOfferDiscount={offerMap.get(p.id) || 0} />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function ShopPage() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <StoreHeader />
      <Suspense fallback={<div className="kpp-container" style={{ paddingTop: 40 }}>Loading catalog...</div>}>
        <ShopCatalogInner />
      </Suspense>
      <StoreFooter />
    </div>
  );
}
