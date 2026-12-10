'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SITE_CONFIG } from '@/lib/constants';
import { formatDateIN, formatINR } from '@/lib/format';
import type { ColorSwatch, Product, SiteConfigData } from '@/lib/types';

export default function SiteConsolePage() {
  const [config, setConfig] = useState<SiteConfigData>(DEFAULT_SITE_CONFIG);
  const [customColors, setCustomColors] = useState<ColorSwatch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [msg, setMsg] = useState('');

  // Quick add selects
  const [top8AddId, setTop8AddId] = useState('');
  const [hand8AddId, setHand8AddId] = useState('');
  const [offerAddId, setOfferAddId] = useState('');
  const [offerAddDisc, setOfferAddDisc] = useState(30);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#8b3154');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/site-console', { cache: 'no-store' });
    if (!res.ok) return;
    const d = await res.json();
    const activeCfg = d.draftConfig || d.config || DEFAULT_SITE_CONFIG;
    setConfig(activeCfg);
    setHasDraft(Boolean(d.draftConfig));
    setPublishedAt(d.publishedAt ?? null);
    setCustomColors(Array.isArray(d.customColors) ? d.customColors : []);
    setProducts(d.products ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const uploadMedia = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder', 'site-console');
    const res = await fetch('/api/admin/media', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  };

  const saveConfig = async (mode: 'draft' | 'publish') => {
    setMsg(mode === 'draft' ? 'Saving draft...' : 'Publishing to live storefront...');
    const res = await fetch('/api/admin/site-console', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, config, customColors })
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
      return;
    }
    setMsg(mode === 'draft' ? 'Draft saved (not yet published live).' : 'Published live to customer storefront!');
    await load();
  };

  const reorderShowcase = async (kind: 'top8' | 'handloom8', orderedIds: string[]) => {
    const res = await fetch('/api/admin/site-console', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reorder_showcase', kind, orderedIds })
    });
    if (res.ok) {
      setMsg(`Updated ${kind} showcase order.`);
      await load();
    }
  };

  const top8Items = products
    .filter((p) => p.show_in_top8)
    .sort((a, b) => (a.top8_order || 999) - (b.top8_order || 999));
  const hand8Items = products
    .filter((p) => p.show_in_handloom8)
    .sort((a, b) => (a.handloom8_order || 999) - (b.handloom8_order || 999));

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 22 }}>
      <div className="kpp-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Site Console &amp; Storefront Editor</h1>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
            <span className={`kpp-badge ${hasDraft ? 'kpp-badge-warning' : 'kpp-badge-success'}`}>
              {hasDraft ? 'Unpublished Draft Loaded' : 'Live Published'}
            </span>
            {publishedAt && <small style={{ color: 'var(--muted)' }}>Last published: {formatDateIN(publishedAt)}</small>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={() => saveConfig('draft')} className="kpp-btn-secondary" style={{ padding: '10px 16px', borderRadius: 4, cursor: 'pointer' }}>
            Save Draft
          </button>
          <button type="button" onClick={() => saveConfig('publish')} className="kpp-btn">
            Publish Live to Storefront
          </button>
        </div>
      </div>

      {msg && <div className="kpp-card" style={{ color: 'var(--wine)', fontWeight: 700, padding: 12 }}>{msg}</div>}

      {/* Top 8 & Handwoven 8 Ordered Showcases */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 18 }}>
        {[
          { key: 'top8' as const, title: 'Top 8 Showcase', items: top8Items, addId: top8AddId, setAddId: setTop8AddId },
          { key: 'handloom8' as const, title: 'Handwoven Linen & Soft Silk 8', items: hand8Items, addId: hand8AddId, setAddId: setHand8AddId }
        ].map((grp) => {
          const candidates = products.filter((p) => !grp.items.some((x) => x.id === p.id));
          return (
            <section key={grp.key} className="kpp-card">
              <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)', fontSize: 19 }}>
                {grp.title} ({grp.items.length}/8)
              </h2>
              {grp.items.length < 8 && candidates.length > 0 && (
                <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                  <select className="kpp-select" style={{ flex: '1 1 180px', minWidth: 0 }} value={grp.addId || candidates[0].id} onChange={(e) => grp.setAddId(e.target.value)}>
                    {candidates.map((p) => (
                      <option key={p.id} value={p.id}>#{p.sku} · {p.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="kpp-btn"
                    onClick={() =>
                      reorderShowcase(grp.key, [...grp.items.map((x) => x.id), grp.addId || candidates[0].id])
                    }
                  >
                    + Add
                  </button>
                </div>
              )}
              <div style={{ display: 'grid', gap: 8 }}>
                {grp.items.map((p, idx) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, background: '#faf6f0', borderRadius: 4, border: '1px solid var(--line)' }}>
                    <strong style={{ width: 22 }}>{idx + 1}.</strong>
                    <div style={{ flex: 1, fontSize: 12.5 }}>
                      <strong>{p.name}</strong> <small style={{ color: 'var(--muted)' }}>#{p.sku}</small>
                    </div>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const ids = grp.items.map((x) => x.id);
                        [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
                        reorderShowcase(grp.key, ids);
                      }}
                      className="kpp-btn-secondary"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                    >
                      &uarr;
                    </button>
                    <button
                      type="button"
                      disabled={idx === grp.items.length - 1}
                      onClick={() => {
                        const ids = grp.items.map((x) => x.id);
                        [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
                        reorderShowcase(grp.key, ids);
                      }}
                      className="kpp-btn-secondary"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                    >
                      &darr;
                    </button>
                    <button
                      type="button"
                      onClick={() => reorderShowcase(grp.key, grp.items.filter((x) => x.id !== p.id).map((x) => x.id))}
                      className="kpp-btn-danger"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* 4 Core Weave Categories */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Categories (4 Core Weaves)</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', gap: 14 }}>
          {config.categories.map((cat, idx) => (
            <div key={cat.name} style={{ padding: 14, border: '1px solid var(--line)', borderRadius: 6, background: '#faf6f0', display: 'grid', gap: 10 }}>
              <strong style={{ color: 'var(--wine)' }}>{cat.name}</strong>
              {cat.image && <img src={cat.image} alt={cat.name} style={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 4 }} />}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await uploadMedia(f);
                  setConfig((prev) => ({
                    ...prev,
                    categories: prev.categories.map((c, i) => (i === idx ? { ...c, image: url } : c))
                  }));
                }}
              />
              <label className="kpp-label">
                Subtitle Tagline
                <input
                  className="kpp-input"
                  value={cat.subtitle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      categories: prev.categories.map((c, i) => (i === idx ? { ...c, subtitle: e.target.value } : c))
                    }))
                  }
                />
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* Hero, Festival & Craft Media */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 18 }}>
        <section className="kpp-card" style={{ display: 'grid', gap: 10 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Hero Media</h2>
          <label className="kpp-label">
            Hero Poster URL
            <input className="kpp-input" value={config.hero.poster} onChange={(e) => setConfig({ ...config, hero: { ...config.hero, poster: e.target.value } })} />
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const url = await uploadMedia(f);
              setConfig((prev) => ({ ...prev, hero: { ...prev.hero, poster: url } }));
            }}
          />
          <label className="kpp-label">
            Hero Video URL (MP4)
            <input className="kpp-input" value={config.hero.videoSrc} onChange={(e) => setConfig({ ...config, hero: { ...config.hero, videoSrc: e.target.value } })} />
          </label>
          <input
            type="file"
            accept="video/mp4"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const url = await uploadMedia(f);
              setConfig((prev) => ({ ...prev, hero: { ...prev.hero, videoSrc: url } }));
            }}
          />
        </section>

        <section className="kpp-card" style={{ display: 'grid', gap: 10 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Festival Banner</h2>
          <label className="kpp-label">Badge<input className="kpp-input" value={config.festival.badge} onChange={(e) => setConfig({ ...config, festival: { ...config.festival, badge: e.target.value } })} /></label>
          <label className="kpp-label">Title<input className="kpp-input" value={config.festival.title} onChange={(e) => setConfig({ ...config, festival: { ...config.festival, title: e.target.value } })} /></label>
          <label className="kpp-label">Description<textarea className="kpp-textarea" rows={2} value={config.festival.description} onChange={(e) => setConfig({ ...config, festival: { ...config.festival, description: e.target.value } })} /></label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const url = await uploadMedia(f);
              setConfig((prev) => ({ ...prev, festival: { ...prev.festival, image: url } }));
            }}
          />
        </section>

        <section className="kpp-card" style={{ display: 'grid', gap: 10 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Craft Story Section</h2>
          <label className="kpp-label">Title<input className="kpp-input" value={config.craft.title} onChange={(e) => setConfig({ ...config, craft: { ...config.craft, title: e.target.value } })} /></label>
          <label className="kpp-label">Description<textarea className="kpp-textarea" rows={3} value={config.craft.description} onChange={(e) => setConfig({ ...config, craft: { ...config.craft, description: e.target.value } })} /></label>
          <label className="kpp-label">Craft Video / Poster URL<input className="kpp-input" value={config.craft.poster} onChange={(e) => setConfig({ ...config, craft: { ...config.craft, poster: e.target.value } })} /></label>
        </section>
      </div>

      {/* Special Offers Manager */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>Special Offers Section</h2>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--wine)' }}>
            <input
              type="checkbox"
              checked={config.offers.enabled}
              onChange={(e) => setConfig({ ...config, offers: { ...config.offers, enabled: e.target.checked } })}
            />
            Enable Offers Section on Homepage
          </label>
        </div>

        <div className="erp-form-grid" style={{ marginTop: 12 }}>
          <label className="kpp-label">Offer Section Name<input className="kpp-input" value={config.offers.name} onChange={(e) => setConfig({ ...config, offers: { ...config.offers, name: e.target.value } })} /></label>
          <label className="kpp-label">Subtitle<input className="kpp-input" value={config.offers.subtitle} onChange={(e) => setConfig({ ...config, offers: { ...config.offers, subtitle: e.target.value } })} /></label>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <select className="kpp-select" style={{ flex: 1 }} value={offerAddId || products[0]?.id || ''} onChange={(e) => setOfferAddId(e.target.value)}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>#{p.sku} · {p.name} ({formatINR(p.price_inr)})</option>
            ))}
          </select>
          <input type="number" className="kpp-input" style={{ width: 100 }} min={1} max={90} value={offerAddDisc} onChange={(e) => setOfferAddDisc(Number(e.target.value))} />
          <button
            type="button"
            className="kpp-btn"
            onClick={() => {
              const pid = offerAddId || products[0]?.id;
              const p = products.find((x) => x.id === pid);
              if (!p) return;
              setConfig((prev) => ({
                ...prev,
                offers: {
                  ...prev.offers,
                  items: [
                    ...prev.offers.items.filter((x) => x.id !== p.id),
                    {
                      id: p.id,
                      name: p.name,
                      sku: p.sku,
                      mrp: Number(p.mrp_inr || p.price_inr),
                      baseDiscount: Number(p.discount_percent || 0),
                      offerDiscount: offerAddDisc,
                      image_url: p.image_url || ''
                    }
                  ]
                }
              }));
            }}
          >
            + Add to Offers
          </button>
        </div>

        <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
          {config.offers.items.map((oi, idx) => (
            <div key={oi.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, background: '#faf6f0', borderRadius: 4 }}>
              <span>
                <strong>{oi.name}</strong> (Base {oi.baseDiscount}% + Offer {oi.offerDiscount}% OFF)
              </span>
              <button
                type="button"
                className="kpp-btn-danger"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    offers: { ...prev.offers, items: prev.offers.items.filter((_, i) => i !== idx) }
                  }))
                }
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Custom Colours */}
      <section className="kpp-card">
        <h2 className="font-serif" style={{ marginTop: 0, color: 'var(--wine)' }}>Custom Colour Swatches</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <input className="kpp-input" style={{ flex: '1 1 180px', maxWidth: 260 }} placeholder="Colour Name" value={newColorName} onChange={(e) => setNewColorName(e.target.value)} />
          <input type="color" value={newColorHex} onChange={(e) => setNewColorHex(e.target.value)} style={{ height: 40, width: 54 }} />
          <button
            type="button"
            className="kpp-btn"
            onClick={() => {
              if (!newColorName.trim()) return;
              setCustomColors((prev) => [
                ...prev.filter((c) => c.name.toLowerCase() !== newColorName.trim().toLowerCase()),
                { name: newColorName.trim(), hex: newColorHex }
              ]);
              setNewColorName('');
            }}
          >
            + Add Swatch
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {customColors.map((c) => (
            <span key={c.name} className="kpp-badge" style={{ gap: 8, padding: '5px 10px' }}>
              <span style={{ width: 12, height: 12, borderRadius: '50%', background: c.hex, display: 'inline-block' }} />
              {c.name}
              <button
                type="button"
                onClick={() => setCustomColors((prev) => prev.filter((x) => x.name !== c.name))}
                style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--danger)', fontWeight: 700 }}
              >
                &times;
              </button>
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
