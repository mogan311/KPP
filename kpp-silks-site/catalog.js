// KPP Silks Live Catalog & Pricing Utilities
// Catalog products are managed via Admin Portal and synced from Supabase.
window.KPP_PRODUCTS = [];
window.__KPP_SUPABASE_PRODUCTS_LOADED = false;

window.KPP_ESSENTIAL_COLORS = [
  ['Red', '#b72632'],
  ['Crimson', '#9e1b32'],
  ['Maroon', '#6d1026'],
  ['Wine', '#541e29'],
  ['Pink', '#cf7d9b'],
  ['Rose', '#c87888'],
  ['Magenta', '#a82068'],
  ['Orange', '#da762d'],
  ['Coral', '#e06855'],
  ['Peach', '#efb296'],
  ['Yellow', '#d4b400'],
  ['Mustard', '#c39318'],
  ['Gold', '#b18b52'],
  ['Green', '#39704d'],
  ['Emerald', '#1e6b4a'],
  ['Olive', '#6b7a59'],
  ['Mint', '#8ec5a8'],
  ['Teal', '#348b8b'],
  ['Peacock Blue', '#1e6478'],
  ['Blue', '#4365a0'],
  ['Royal Blue', '#24468e'],
  ['Navy', '#273657'],
  ['Sky Blue', '#7aa9cf'],
  ['Purple', '#8060a0'],
  ['Lavender', '#a78ec3'],
  ['Brown', '#80533e'],
  ['Bronze', '#8c5a32'],
  ['Beige', '#d9c7a7'],
  ['Cream', '#f3ebd9'],
  ['Ivory', '#f8f3e9'],
  ['Black', '#282422'],
  ['Grey', '#7f7d79'],
  ['Silver', '#c0c2c9'],
  ['White', '#ffffff']
];

window.KPP_NORMALIZE_PRODUCT = function normalizeProduct(item) {
  if (!item || typeof item !== 'object') return null;

  const rawPrice = item.price_inr ?? item.price;
  const parsedPrice = rawPrice != null && rawPrice !== '' ? Number(rawPrice) : null;
  const rawMrp = item.mrp_inr ?? item.mrp;
  let parsedMrp = rawMrp != null && rawMrp !== '' ? Number(rawMrp) : parsedPrice;
  let parsedDiscount = Number(item.discount_percent ?? item.discountPercent ?? 0);
  if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) parsedDiscount = 0;
  if (parsedDiscount > 99) parsedDiscount = 99;

  // Reconcile MRP, discount %, and selling price cleanly
  let sellingPrice = parsedPrice;
  if (parsedMrp != null && parsedMrp > 0) {
    if (sellingPrice == null || (parsedDiscount > 0 && sellingPrice === parsedMrp)) {
      sellingPrice = Math.round(parsedMrp * (1 - parsedDiscount / 100));
    }
    if (parsedDiscount <= 0 && sellingPrice != null && sellingPrice < parsedMrp) {
      parsedDiscount = Math.round(((parsedMrp - sellingPrice) / parsedMrp) * 100);
    }
  } else if (sellingPrice != null) {
    parsedMrp = sellingPrice;
  }

  const rawCols = Array.isArray(item.collections) && item.collections.length
    ? item.collections
    : String(item.collection_name || item.collection || 'Pure Handlooms')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

  const primaryCol = rawCols[0] || item.collection_name || item.collection || 'Pure Handlooms';
  const rawType = String(item.saree_type || '').trim();
  let normalizedType = rawType;
  if (!normalizedType || normalizedType === 'Linen & Soft Silk Saree') {
    const hint = `${item.category || ''} ${item.name || ''}`.toLowerCase();
    if (rawType.toLowerCase().includes('normal') || hint.includes('cotton') || hint.includes('soft') || hint.includes('linen')) {
      normalizedType = 'Normal Saree';
    } else {
      normalizedType = 'Silk Saree';
    }
  }

  const rawImgs = Array.isArray(item.image_urls) && item.image_urls.length
    ? item.image_urls.filter(Boolean)
    : (Array.isArray(item.images) && item.images.length ? item.images.filter(Boolean) : []);
  const primaryImg = item.image_url || item.image || rawImgs[0] || 'assets/edit-one-model.png';
  const imagesList = rawImgs.length ? rawImgs : [primaryImg];

  return {
    id: String(item.id || item.slug || ''),
    slug: String(item.slug || item.id || ''),
    sku: String(item.sku || ''),
    name: String(item.name || 'Handloom Saree'),
    saree_type: normalizedType,
    collection: primaryCol,
    collections: rawCols,
    category: String(item.category || 'Kanchipuram silk saree'),
    colour: String(item.colour || 'Classic Silk'),
    colourHex: String(item.colour_hex || item.colourHex || '#8b3154'),
    mrp: parsedMrp,
    discountPercent: Math.round(parsedDiscount * 10) / 10,
    price: sellingPrice,
    stock: (item.is_out_of_stock ? false : (item.stock_count != null ? Number(item.stock_count) > 0 : item.stock !== false)),
    stock_count: item.stock_count != null ? Number(item.stock_count) : 1,
    is_out_of_stock: Boolean(item.is_out_of_stock || (item.stock_count != null && Number(item.stock_count) <= 0)),
    material: item.material || '100% Pure Mulberry Silk',
    weave: item.weave || 'Traditional Handloom',
    saree_length: item.saree_length || '6.3 metres (with blouse piece)',
    blouse_details: item.blouse_details || 'Unstitched matching blouse piece included',
    blouse_image_url: item.blouse_image_url || null,
    image: primaryImg,
    images: imagesList,
    subtitle: item.subtitle || `${item.colour || 'Handloom'} · ${item.category || 'Pure Silk'}`,
    description: item.description || 'Authentic handloom saree crafted by KPP master weavers.',
    productNotes: item.care_instructions || item.productNotes || 'Silk Mark certified pure handloom quality.',
    is_published: item.is_published !== false,
    showInTop8: Boolean(item.show_in_top8 ?? item.showInTop8),
    top8Order: Number(item.top8_order ?? item.top8Order ?? 0) || 0,
    showInHandloom8: Boolean(item.show_in_handloom8 ?? item.showInHandloom8),
    handloom8Order: Number(item.handloom8_order ?? item.handloom8Order ?? 0) || 0,
    created_at: item.created_at || ''
  };
};

window.KPP_GET_PRODUCTS = () => {
  const base = Array.isArray(window.KPP_PRODUCTS) ? window.KPP_PRODUCTS : [];
  if (window.__KPP_SUPABASE_PRODUCTS_LOADED) {
    return base;
  }
  // Fallback cache only before live DB sync completes
  try {
    const cached = JSON.parse(localStorage.getItem('kpp-cached-products') || '[]');
    if (Array.isArray(cached) && cached.length) {
      const normalized = cached.map(window.KPP_NORMALIZE_PRODUCT).filter(Boolean);
      if (!base.length) return normalized;
      const merged = [...base];
      normalized.forEach(item => {
        if (!merged.some(existing => existing.id === item.id)) merged.push(item);
      });
      return merged;
    }
  } catch (err) {}
  return base;
};

window.KPP_FORMAT_PRICE = amount => {
  if (amount == null || Number.isNaN(Number(amount))) return 'Price on request';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount));
};

window.KPP_PRICE_HTML = function formatPriceHtml(product, opts = {}) {
  if (!product) return '';
  const price = product.price != null ? Number(product.price) : null;
  const mrp = product.mrp != null ? Number(product.mrp) : null;
  let pct = Number(product.discountPercent || 0);

  if (price == null) return '<span class="kpp-price-wrap"><strong class="kpp-price-selling">Price on request</strong></span>';

  const hasDiscount = mrp != null && mrp > price && price >= 0;
  if (hasDiscount && pct <= 0) {
    pct = Math.round(((mrp - price) / mrp) * 100);
  }
  const savings = hasDiscount ? Math.round(mrp - price) : 0;

  if (!hasDiscount || pct <= 0) {
    return `<span class="kpp-price-wrap"><strong class="kpp-price-selling">${window.KPP_FORMAT_PRICE(price)}</strong></span>`;
  }

  const pctStr = Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace(/\.0$/, '');
  const savingsText = opts.showSavings
    ? `${pctStr}% OFF &middot; You save ${window.KPP_FORMAT_PRICE(savings)}`
    : `${pctStr}% OFF`;

  return `
    <span class="kpp-price-wrap">
      <strong class="kpp-price-selling">${window.KPP_FORMAT_PRICE(price)}</strong>
      <del class="kpp-price-mrp">${window.KPP_FORMAT_PRICE(mrp)}</del>
      <span class="kpp-price-off">${savingsText}</span>
    </span>
  `;
};
