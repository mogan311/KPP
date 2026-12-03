'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ImageCropperModal } from '@/components/ImageCropperModal';
import {
  CANONICAL_CATEGORIES,
  CANONICAL_COLLECTIONS,
  ESSENTIAL_COLORS,
  PRODUCT_NOTES,
  SAREE_HIGHLIGHTS,
  SAREE_TYPE_CATEGORIES,
  TAX_CLASSIFICATIONS
} from '@/lib/constants';
import { calculateSellingPrice, formatINR } from '@/lib/format';
import type { ColorSwatch, Product } from '@/lib/types';

export default function AdminCatalogPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [customColors, setCustomColors] = useState<ColorSwatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Filter / Search
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sareeType, setSareeType] = useState<'Silk Saree' | 'Normal Saree'>('Silk Saree');
  const [category, setCategory] = useState<string>('Kanchipuram silk saree');
  const [name, setName] = useState('');
  const [collections, setCollections] = useState<string[]>(['Premium Collection']);
  const [mrp, setMrp] = useState<number>(28000);
  const [discountPct, setDiscountPct] = useState<number>(0);
  const [costPrice, setCostPrice] = useState<number>(0);
  const [colour, setColour] = useState('Red');
  const [colourHex, setColourHex] = useState('#b72632');
  const [showCreateColor, setShowCreateColor] = useState(false);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#8b3154');

  const [taxClass, setTaxClass] = useState('silk_saree');
  const [hsnCode, setHsnCode] = useState('5007');
  const [material, setMaterial] = useState('100% Pure Mulberry Silk');
  const [weave, setWeave] = useState('Traditional Handloom Korvai Pit Loom');
  const [sareeLength, setSareeLength] = useState('6.3 metres (including 0.8m blouse piece)');
  const [blouseDetails, setBlouseDetails] = useState('Included matching unstitched blouse piece with zari border');
  const [stockCount, setStockCount] = useState<number>(1);
  const [reorderLevel, setReorderLevel] = useState<number>(2);
  const [isPublished, setIsPublished] = useState(true);
  const [isOutOfStock, setIsOutOfStock] = useState(false);
  const [showInTop8, setShowInTop8] = useState(false);
  const [showInHandloom8, setShowInHandloom8] = useState(false);
  const [description, setDescription] = useState('');
  const [careInstructions, setCareInstructions] = useState('');

  // Media staging + cropper
  const [stagedPhotos, setStagedPhotos] = useState<File[]>([]);
  const [stagedBlouse, setStagedBlouse] = useState<File | null>(null);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [existingBlouseUrl, setExistingBlouseUrl] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<{
    file: File;
    ratio: 'free' | 'perspective' | '3:4' | '1:1' | '4:3' | 'circle';
    onDone: (f: File) => void;
  } | null>(null);

  // Inline edits state per product
  const [inlineDrafts, setInlineDrafts] = useState<Record<string, { mrp: number; discount: number; stock: number }>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, siteRes] = await Promise.all([
        fetch('/api/admin/products', { cache: 'no-store' }),
        fetch('/api/admin/site-console', { cache: 'no-store' })
      ]);
      const prodData = await prodRes.json();
      const siteData = await siteRes.json();
      const list: Product[] = prodData.products ?? [];
      setProducts(list);
      setCustomColors(Array.isArray(siteData.customColors) ? siteData.customColors : []);

      const drafts: Record<string, { mrp: number; discount: number; stock: number }> = {};
      list.forEach((p) => {
        drafts[p.id] = {
          mrp: Number(p.mrp_inr || p.price_inr || 0),
          discount: Number(p.discount_percent || 0),
          stock: Number(p.stock_count || 0)
        };
      });
      setInlineDrafts(drafts);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const availableColors = useMemo(() => {
    const map = new Map<string, ColorSwatch>();
    ESSENTIAL_COLORS.forEach((c) => map.set(c.name.toLowerCase(), c));
    customColors.forEach((c) => {
      if (c?.name) map.set(c.name.toLowerCase(), { name: c.name, hex: c.hex || '#8b3154' });
    });
    return Array.from(map.values());
  }, [customColors]);

  const sellingPreview = calculateSellingPrice(mrp, discountPct);
  const top8Used = products.filter((p) => p.show_in_top8 && !p.is_archived).length;
  const hand8Used = products.filter((p) => p.show_in_handloom8 && !p.is_archived).length;

  const resetForm = () => {
    setEditingId(null);
    setSareeType('Silk Saree');
    setCategory('Kanchipuram silk saree');
    setName('');
    setCollections(['Premium Collection']);
    setMrp(28000);
    setDiscountPct(0);
    setCostPrice(0);
    setColour('Red');
    setColourHex('#b72632');
    setTaxClass('silk_saree');
    setHsnCode('5007');
    setMaterial('100% Pure Mulberry Silk');
    setWeave('Traditional Handloom Korvai Pit Loom');
    setSareeLength('6.3 metres (including 0.8m blouse piece)');
    setBlouseDetails('Included matching unstitched blouse piece with zari border');
    setStockCount(1);
    setReorderLevel(2);
    setIsPublished(true);
    setIsOutOfStock(false);
    setShowInTop8(false);
    setShowInHandloom8(false);
    setDescription('');
    setCareInstructions('');
    setStagedPhotos([]);
    setStagedBlouse(null);
    setExistingImages([]);
    setExistingBlouseUrl(null);
  };

  const startEdit = (p: Product) => {
    setEditingId(p.id);
    setSareeType(p.saree_type || 'Silk Saree');
    setCategory(p.category);
    setName(p.name);
    setCollections(Array.isArray(p.collections) && p.collections.length ? p.collections : ['Pure Handlooms']);
    setMrp(Number(p.mrp_inr || p.price_inr || 0));
    setDiscountPct(Number(p.discount_percent || 0));
    setCostPrice(Number(p.cost_price_inr || 0));
    setColour(p.colour || 'Red');
    setColourHex(p.colour_hex || '#8b3154');
    setTaxClass(p.tax_classification || 'silk_saree');
    setHsnCode(p.hsn_code || '5007');
    setMaterial(p.material || '');
    setWeave(p.weave || '');
    setSareeLength(p.saree_length || '');
    setBlouseDetails(p.blouse_details || '');
    setStockCount(Number(p.stock_count || 0));
    setReorderLevel(Number(p.reorder_level || 2));
    setIsPublished(p.is_published !== false);
    setIsOutOfStock(Boolean(p.is_out_of_stock));
    setShowInTop8(Boolean(p.show_in_top8));
    setShowInHandloom8(Boolean(p.show_in_handloom8));
    setDescription(p.description || '');
    setCareInstructions(p.care_instructions || '');
    setExistingImages(
      (Array.isArray(p.image_urls) ? p.image_urls : []).filter((u) => u && u !== p.blouse_image_url)
    );
    setExistingBlouseUrl(p.blouse_image_url || null);
    setStagedPhotos([]);
    setStagedBlouse(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const uploadFile = async (file: File, folder: string): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder', folder);
    const res = await fetch('/api/admin/media', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  };

  const handleSaveCustomColor = async () => {
    if (!newColorName.trim()) return;
    const updated = [
      ...customColors.filter((c) => c.name.toLowerCase() !== newColorName.trim().toLowerCase()),
      { name: newColorName.trim(), hex: newColorHex }
    ];
    setCustomColors(updated);
    setColour(newColorName.trim());
    setColourHex(newColorHex);
    setShowCreateColor(false);
    setNewColorName('');

    // Persist to site config custom colors
    const siteRes = await fetch('/api/admin/site-console');
    const siteData = await siteRes.json();
    await fetch('/api/admin/site-console', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'publish', config: siteData.config, customColors: updated })
    });
    setStatusMsg(`Added custom colour "${newColorName.trim()}" and synced to storefront filters.`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (collections.length === 0) {
      setStatusMsg('Select at least one collection.');
      return;
    }

    setSaving(true);
    setStatusMsg('Uploading media and saving saree...');

    try {
      const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30) || 'saree';
      let uploadedGallery = [...existingImages];
      if (stagedPhotos.length > 0) {
        for (const f of stagedPhotos) {
          uploadedGallery.push(await uploadFile(f, `products/${slugBase}`));
        }
      }

      let blouseUrl = existingBlouseUrl;
      if (stagedBlouse) {
        blouseUrl = await uploadFile(stagedBlouse, `products/${slugBase}/blouse`);
      }

      const payload = {
        name,
        saree_type: sareeType,
        category,
        collections,
        mrp_inr: mrp,
        discount_percent: discountPct,
        cost_price_inr: costPrice,
        colour,
        colour_hex: colourHex,
        material,
        weave,
        saree_length: sareeLength,
        blouse_details: blouseDetails,
        hsn_code: hsnCode,
        tax_classification: taxClass,
        description,
        care_instructions: careInstructions,
        stock_count: stockCount,
        reorder_level: reorderLevel,
        is_out_of_stock: isOutOfStock,
        is_published: isPublished,
        show_in_top8: showInTop8,
        show_in_handloom8: showInHandloom8,
        image_urls: uploadedGallery,
        blouse_image_url: blouseUrl
      };

      const res = await fetch(editingId ? `/api/admin/products/${editingId}` : '/api/admin/products', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save product');

      setStatusMsg(
        `Saved "${data.product.name}" (SKU #${data.product.sku}) at ${formatINR(data.product.price_inr)}.`
      );
      resetForm();
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? `Error: ${err.message}` : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleInlineSave = async (p: Product) => {
    const draft = inlineDrafts[p.id];
    if (!draft) return;
    setStatusMsg(`Updating SKU #${p.sku}...`);
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mrp_inr: draft.mrp,
        discount_percent: draft.discount,
        stock_count: draft.stock,
        stock_adjustment_reason: 'Inline catalog update'
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(`Inline update failed: ${data.error}`);
      return;
    }
    setStatusMsg(`Updated SKU #${p.sku} (${formatINR(data.product.price_inr)}, Stock: ${data.product.stock_count}).`);
    await loadData();
  };

  const handleQuickToggle = async (p: Product, field: 'is_published' | 'is_out_of_stock') => {
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: !p[field] })
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(`Error: ${data.error}`);
      return;
    }
    await loadData();
  };

  const handleArchive = async (p: Product) => {
    if (!confirm(`Archive "${p.name}" (SKU #${p.sku})? Historical invoices and stock records are preserved.`)) return;
    const res = await fetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
    if (res.ok) {
      setStatusMsg(`Archived SKU #${p.sku}.`);
      await loadData();
    }
  };

  const filteredProducts = products.filter((p) => {
    if (p.is_archived) return false;
    if (catFilter && p.category !== catFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!`${p.name} ${p.sku} ${p.colour || ''} ${p.category}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {/* Product Upload / Edit Card */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1 className="font-serif" style={{ margin: 0, color: 'var(--wine)', fontSize: 26 }}>
              {editingId ? `Edit Saree: ${name}` : 'Upload a New Saree'}
            </h1>
            <small style={{ color: 'var(--muted)' }}>
              SKUs are generated atomically by PostgreSQL on save. Stock changes append immutable movement records.
            </small>
          </div>
          {editingId && (
            <button type="button" onClick={resetForm} className="kpp-btn-secondary" style={{ padding: '8px 14px', borderRadius: 4, cursor: 'pointer' }}>
              Cancel Editing
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14, marginTop: 18 }}>
          <label className="kpp-label">
            Saree Type *
            <select
              className="kpp-select"
              value={sareeType}
              onChange={(e) => {
                const nextType = e.target.value as 'Silk Saree' | 'Normal Saree';
                setSareeType(nextType);
                setCategory(SAREE_TYPE_CATEGORIES[nextType][0]);
              }}
            >
              <option value="Silk Saree">Silk Saree (Kanchipuram &amp; Bridal)</option>
              <option value="Normal Saree">Normal Saree (Cotton &amp; Soft Silks)</option>
            </select>
          </label>

          <label className="kpp-label">
            Category (Weave) *
            <select
              className="kpp-select"
              value={category}
              onChange={(e) => {
                const c = e.target.value;
                setCategory(c);
                setSareeType(c === 'Cotton sarees' || c === 'Soft silks' ? 'Normal Saree' : 'Silk Saree');
              }}
            >
              {CANONICAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          <label className="kpp-label">
            Product Name *
            <input className="kpp-input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Royal Korvai Pure Silk Saree" />
          </label>

          <label className="kpp-label">
            Tax Classification &amp; HSN *
            <select
              className="kpp-select"
              value={taxClass}
              onChange={(e) => {
                const val = e.target.value;
                setTaxClass(val);
                const found = TAX_CLASSIFICATIONS.find((t) => t.value === val);
                if (found) setHsnCode(found.defaultHsn);
              }}
            >
              {TAX_CLASSIFICATIONS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </label>

          <label className="kpp-label">
            Original MRP (INR) *
            <input className="kpp-input" type="number" min={1} required value={mrp} onChange={(e) => setMrp(Number(e.target.value))} />
          </label>

          <label className="kpp-label">
            Discount (%)
            <input className="kpp-input" type="number" min={0} max={99} step={0.5} value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value))} />
          </label>

          <label className="kpp-label">
            Selling Price (Auto)
            <input className="kpp-input" readOnly value={formatINR(sellingPreview)} style={{ background: '#f7f2eb', fontWeight: 700, color: 'var(--wine)' }} />
          </label>

          <label className="kpp-label">
            Unit Cost Price (INR)
            <input className="kpp-input" type="number" min={0} value={costPrice} onChange={(e) => setCostPrice(Number(e.target.value))} />
          </label>

          <label className="kpp-label">
            Colour Swatch *
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                className="kpp-select"
                value={showCreateColor ? '__NEW__' : colour}
                onChange={(e) => {
                  if (e.target.value === '__NEW__') {
                    setShowCreateColor(true);
                  } else {
                    setShowCreateColor(false);
                    const picked = availableColors.find((c) => c.name === e.target.value);
                    setColour(e.target.value);
                    if (picked) setColourHex(picked.hex);
                  }
                }}
              >
                {availableColors.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
                <option value="__NEW__">+ Create new colour</option>
              </select>
              <span style={{ width: 28, height: 28, borderRadius: '50%', background: colourHex, border: '1px solid #d5cabd', flex: 'none' }} />
            </div>
          </label>

          <label className="kpp-label">
            Stock Quantity *
            <input className="kpp-input" type="number" min={0} required value={stockCount} onChange={(e) => setStockCount(Number(e.target.value))} />
          </label>

          <label className="kpp-label">
            Reorder Alert Level
            <input className="kpp-input" type="number" min={0} value={reorderLevel} onChange={(e) => setReorderLevel(Number(e.target.value))} />
          </label>

          <label className="kpp-label">
            HSN Code
            <input className="kpp-input" required value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} />
          </label>

          <label className="kpp-label">
            Material
            <input className="kpp-input" value={material} onChange={(e) => setMaterial(e.target.value)} />
          </label>

          <label className="kpp-label">
            Weave
            <input className="kpp-input" value={weave} onChange={(e) => setWeave(e.target.value)} />
          </label>

          <label className="kpp-label">
            Saree Length
            <input className="kpp-input" value={sareeLength} onChange={(e) => setSareeLength(e.target.value)} />
          </label>

          <label className="kpp-label">
            Blouse Details
            <input className="kpp-input" value={blouseDetails} onChange={(e) => setBlouseDetails(e.target.value)} />
          </label>

          {showCreateColor && (
            <div style={{ gridColumn: '1 / -1', background: '#faf5ed', border: '1px dashed var(--gold)', padding: 12, borderRadius: 6, display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
              <label className="kpp-label" style={{ flex: 1, minWidth: 180 }}>
                New Colour Name
                <input className="kpp-input" value={newColorName} onChange={(e) => setNewColorName(e.target.value)} placeholder="e.g. Peacock Magenta" />
              </label>
              <label className="kpp-label">
                Swatch Hex
                <input type="color" value={newColorHex} onChange={(e) => setNewColorHex(e.target.value)} style={{ height: 40, width: 64 }} />
              </label>
              <button type="button" onClick={handleSaveCustomColor} className="kpp-btn">Add Colour Swatch</button>
            </div>
          )}

          {/* Collections */}
          <div style={{ gridColumn: '1 / -1' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#5b4d44', marginBottom: 6 }}>Collections *</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
              {CANONICAL_COLLECTIONS.map((col) => {
                const checked = collections.includes(col);
                return (
                  <label key={col} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: '#faf6f0', border: '1px solid var(--line)', borderRadius: 4, cursor: 'pointer', fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCollections((prev) =>
                          checked ? prev.filter((c) => c !== col) : [...prev, col]
                        )
                      }
                    />
                    <span>{col}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Showcase & Publish Flags */}
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
              Publish to Storefront
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#991b1b' }}>
              <input type="checkbox" checked={isOutOfStock} onChange={(e) => setIsOutOfStock(e.target.checked)} />
              Mark Out of Stock
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={showInTop8}
                disabled={top8Used >= 8 && !showInTop8}
                onChange={(e) => setShowInTop8(e.target.checked)}
              />
              Top 8 Showcase ({top8Used}/8)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={showInHandloom8}
                disabled={hand8Used >= 8 && !showInHandloom8}
                onChange={(e) => setShowInHandloom8(e.target.checked)}
              />
              Handwoven 8 Showcase ({hand8Used}/8)
            </label>
          </div>

          {/* Preset Highlights + Description */}
          <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 10 }}>
            <select
              className="kpp-select"
              value=""
              onChange={(e) => {
                if (e.target.value) setDescription(e.target.value);
              }}
            >
              <option value="">-- Optional: Fill Description from 10 Saree Highlights --</option>
              {SAREE_HIGHLIGHTS.map((h, i) => (
                <option key={i} value={h}>{i + 1}. {h.slice(0, 75)}...</option>
              ))}
            </select>
            <label className="kpp-label">
              Product Description *
              <textarea className="kpp-textarea" rows={3} required value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>

            <select
              className="kpp-select"
              value=""
              onChange={(e) => {
                if (e.target.value) setCareInstructions(e.target.value);
              }}
            >
              <option value="">-- Optional: Fill Care Notes from 10 Product Notes --</option>
              {PRODUCT_NOTES.map((n, i) => (
                <option key={i} value={n}>{i + 1}. {n.slice(0, 75)}...</option>
              ))}
            </select>
            <label className="kpp-label">
              Care Instructions / Notes
              <textarea className="kpp-textarea" rows={2} value={careInstructions} onChange={(e) => setCareInstructions(e.target.value)} />
            </label>
          </div>

          {/* Media Upload with Cropper */}
          <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            <div style={{ border: '1px dashed #d5c4b1', padding: 12, borderRadius: 6 }}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6 }}>Saree Photos (Unlimited, Free 4-Corner Cropper)</div>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.currentTarget.value = '';
                  if (!files.length) return;
                  const startIdx = stagedPhotos.length;
                  setStagedPhotos((prev) => [...prev, ...files]);
                  setCropTarget({
                    file: files[0],
                    ratio: 'free',
                    onDone: (cropped) => {
                      setStagedPhotos((prev) => prev.map((item, i) => (i === startIdx ? cropped : item)));
                      setCropTarget(null);
                    }
                  });
                }}
              />
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                {stagedPhotos.length > 0
                  ? `${stagedPhotos.length} new photo(s) staged`
                  : existingImages.length > 0
                  ? `${existingImages.length} existing photo(s) kept`
                  : 'No photos selected'}
              </div>
              {stagedPhotos.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {stagedPhotos.map((photo, idx) => (
                    <div key={`${photo.name}-${idx}`} style={{ border: '1px solid var(--line)', borderRadius: 4, padding: 6, background: '#faf6f0', fontSize: 11, display: 'grid', gap: 4 }}>
                      <span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{photo.name}</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          onClick={() =>
                            setCropTarget({
                              file: photo,
                              ratio: 'free',
                              onDone: (cropped) => {
                                setStagedPhotos((prev) => prev.map((item, i) => (i === idx ? cropped : item)));
                                setCropTarget(null);
                              }
                            })
                          }
                          style={{ padding: '2px 6px', fontSize: 10, cursor: 'pointer', border: '1px solid #d5cabd', background: '#fff', borderRadius: 3 }}
                        >
                          Crop
                        </button>
                        <button
                          type="button"
                          onClick={() => setStagedPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ padding: '2px 6px', fontSize: 10, cursor: 'pointer', border: '1px solid #e5b7b7', background: '#fff5f5', color: '#991b1b', borderRadius: 3 }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ border: '1px dashed var(--gold)', padding: 12, borderRadius: 6, background: '#fdf9f5' }}>
              <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--wine)', marginBottom: 6 }}>
                Dedicated Blouse Photo (Badged &ldquo;BLOUSE&rdquo; on Storefront)
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.currentTarget.value = '';
                  if (!file) return;
                  setCropTarget({
                    file,
                    ratio: 'free',
                    onDone: (cropped) => {
                      setStagedBlouse(cropped);
                      setCropTarget(null);
                    }
                  });
                }}
              />
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{stagedBlouse ? `Staged: ${stagedBlouse.name}` : existingBlouseUrl ? 'Existing blouse photo kept' : 'Optional'}</span>
                {stagedBlouse && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setCropTarget({
                          file: stagedBlouse,
                          ratio: 'free',
                          onDone: (cropped) => {
                            setStagedBlouse(cropped);
                            setCropTarget(null);
                          }
                        })
                      }
                      style={{ padding: '2px 6px', fontSize: 10, cursor: 'pointer', border: '1px solid #d5cabd', background: '#fff', borderRadius: 3 }}
                    >
                      Crop
                    </button>
                    <button
                      type="button"
                      onClick={() => setStagedBlouse(null)}
                      style={{ padding: '2px 6px', fontSize: 10, cursor: 'pointer', border: '1px solid #e5b7b7', background: '#fff5f5', color: '#991b1b', borderRadius: 3 }}
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <button type="submit" disabled={saving} className="kpp-btn">
              {saving ? 'Saving...' : editingId ? 'Update Saree' : 'Save Saree to Catalog'}
            </button>
            {statusMsg && <span style={{ fontSize: 13, color: 'var(--wine)', fontWeight: 600 }}>{statusMsg}</span>}
          </div>
        </form>
      </section>

      {/* Catalog Table with Inline Price, Stock & Status Editing */}
      <section className="kpp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <h2 className="font-serif" style={{ margin: 0, color: 'var(--wine)' }}>
            Live Catalog ({filteredProducts.length} active SKUs)
          </h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="search"
              className="kpp-input"
              placeholder="Search name, SKU, colour..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 220 }}
            />
            <select className="kpp-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} style={{ width: 190 }}>
              <option value="">All Categories</option>
              {CANONICAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)' }}>Loading catalog...</p>
        ) : (
          <div className="kpp-table-wrap">
            <table className="kpp-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Saree</th>
                  <th>Category</th>
                  <th>MRP</th>
                  <th>Disc %</th>
                  <th>Selling</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((p) => {
                  const d = inlineDrafts[p.id] ?? {
                    mrp: Number(p.mrp_inr || p.price_inr),
                    discount: Number(p.discount_percent || 0),
                    stock: Number(p.stock_count || 0)
                  };
                  return (
                    <tr key={p.id}>
                      <td><strong>#{p.sku}</strong></td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {p.image_url && (
                            <img src={p.image_url} alt={p.name} style={{ width: 38, height: 48, objectFit: 'cover', borderRadius: 3 }} />
                          )}
                          <div>
                            <div style={{ fontWeight: 600 }}>{p.name}</div>
                            <small style={{ color: 'var(--muted)' }}>{p.colour}</small>
                          </div>
                        </div>
                      </td>
                      <td>{p.category}</td>
                      <td>
                        <input
                          type="number"
                          className="kpp-input"
                          style={{ width: 92, padding: '5px 7px' }}
                          value={d.mrp}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...d, mrp: Number(e.target.value) }
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="kpp-input"
                          style={{ width: 65, padding: '5px 7px' }}
                          min={0}
                          max={99}
                          value={d.discount}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...d, discount: Number(e.target.value) }
                            }))
                          }
                        />
                      </td>
                      <td><strong>{formatINR(calculateSellingPrice(d.mrp, d.discount))}</strong></td>
                      <td>
                        <input
                          type="number"
                          className="kpp-input"
                          style={{ width: 65, padding: '5px 7px' }}
                          min={0}
                          value={d.stock}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...d, stock: Number(e.target.value) }
                            }))
                          }
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => handleQuickToggle(p, 'is_published')}
                            className={`kpp-badge ${p.is_published ? 'kpp-badge-success' : 'kpp-badge-warning'}`}
                            style={{ cursor: 'pointer' }}
                          >
                            {p.is_published ? 'Published' : 'Draft'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickToggle(p, 'is_out_of_stock')}
                            className={`kpp-badge ${p.is_out_of_stock ? 'kpp-badge-danger' : 'kpp-badge-success'}`}
                            style={{ cursor: 'pointer' }}
                          >
                            {p.is_out_of_stock ? 'Out of Stock' : 'In Stock'}
                          </button>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button type="button" onClick={() => handleInlineSave(p)} className="kpp-btn" style={{ padding: '5px 10px', fontSize: 11 }}>
                            Save Inline
                          </button>
                          <button type="button" onClick={() => startEdit(p)} className="kpp-btn-secondary" style={{ padding: '5px 10px', fontSize: 11, borderRadius: 4, cursor: 'pointer' }}>
                            Full Edit
                          </button>
                          <button type="button" onClick={() => handleArchive(p)} className="kpp-btn-danger" style={{ padding: '5px 10px', fontSize: 11, borderRadius: 4, cursor: 'pointer' }}>
                            Archive
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ImageCropperModal
        file={cropTarget?.file || null}
        defaultRatio={cropTarget?.ratio || '3:4'}
        onCancel={() => setCropTarget(null)}
        onComplete={(f) => cropTarget?.onDone(f)}
      />
    </div>
  );
}
