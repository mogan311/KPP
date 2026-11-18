(() => {
  const $ = selector => document.querySelector(selector);

  const CANONICAL_COLLECTIONS = [
    'Premium Collection',
    'Bridal Collection',
    'Festive Heritage Collection',
    'Master Weaver Heirloom Edition',
    'Pure Handlooms',
    'Linen & Soft Silk Edit'
  ];

  const ALL_CATEGORIES = [
    'Kanchipuram silk saree',
    'Bridal silks',
    'Cotton sarees',
    'Soft silks'
  ];

  const params = new URLSearchParams(location.search);
  const isOffersMode = params.get('offers') === 'true';
  let selectedSareeType = normalizeSareeType(params.get('type') || '');
  let selectedCategory = normalizeCat(params.get('category') || '');
  let selectedCollection = normalizeCol(params.get('collection') || '');

  let initializedCategoryCheck = Boolean(selectedCategory);
  let initializedCollectionCheck = Boolean(selectedCollection);

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  function normalizeSareeType(raw) {
    if (!raw) return '';
    const lower = String(raw).toLowerCase().trim();
    if (lower.includes('normal') || lower.includes('linen') || lower.includes('cotton') || lower.includes('daily')) {
      return 'Normal Saree';
    }
    if (lower.includes('silk')) return 'Silk Saree';
    return raw;
  }

  function normalizeCat(name) {
    if (!name) return '';
    const lower = String(name).toLowerCase().replace(/skills/g, 'silks').trim();
    if (lower.includes('kanchi') || lower.includes('kanjivaram')) return 'Kanchipuram silk saree';
    if (lower.includes('cotton') || lower.includes('banaras')) return 'Cotton sarees';
    if (lower.includes('soft')) return 'Soft silks';
    if (lower.includes('bridal')) return 'Bridal silks';
    return name;
  }

  function normalizeCol(name) {
    if (!name) return '';
    const lower = String(name).toLowerCase();
    if (lower.includes('premium')) return 'Premium Collection';
    if (lower.includes('bridal')) return 'Bridal Collection';
    if (lower.includes('linen') || lower.includes('daily')) return 'Linen & Soft Silk Edit';
    if (lower.includes('pure handloom')) return 'Pure Handlooms';
    if (lower.includes('festive') || lower.includes('temple')) return 'Festive Heritage Collection';
    if (lower.includes('master') || lower.includes('heirloom')) return 'Master Weaver Heirloom Edition';
    return name;
  }

  const requestedSort = params.get('sort');
  if (requestedSort && $('#sortSelect')) $('#sortSelect').value = requestedSort;

  function buildPalette() {
    const map = new Map();
    const essentials = Array.isArray(window.KPP_ESSENTIAL_COLORS)
      ? window.KPP_ESSENTIAL_COLORS
      : [
          ['Red', '#b72632'], ['Maroon', '#6d1026'], ['Pink', '#cf7d9b'], ['Gold', '#b18b52'],
          ['Green', '#39704d'], ['Blue', '#4365a0'], ['Purple', '#8060a0'], ['Beige', '#d9c7a7']
        ];

    essentials.forEach(([name, hex]) => {
      if (name) map.set(name.toLowerCase(), [name, hex || '#8b3154']);
    });

    const addCustom = (name, hex) => {
      const cleanName = String(name || '').trim();
      if (!cleanName || cleanName.toLowerCase() === 'classic silk') return;
      map.set(cleanName.toLowerCase(), [cleanName, hex || '#8b3154']);
    };

    const customList = Array.isArray(window.KPP_CUSTOM_COLORS) ? window.KPP_CUSTOM_COLORS : [];
    customList.forEach(c => {
      if (Array.isArray(c)) addCustom(c[0], c[1]);
      else if (c && typeof c === 'object') addCustom(c.name, c.hex);
    });

    // Fallback: include any custom colour present in published catalog products
    const allProds = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
    allProds.forEach(p => addCustom(p.colour, p.colourHex));

    return [...map.values()];
  }

  function renderColorFilters() {
    const container = $('#colorFilters');
    if (!container) return;
    const prevChecked = new Set(
      [...container.querySelectorAll('input:checked')].map(i => i.value.toLowerCase())
    );
    const palette = buildPalette();
    container.innerHTML = palette.map(([name, hex]) => `
      <label class="color-option" title="${escapeHtml(name)}">
        <input type="checkbox" value="${escapeHtml(name)}" ${prevChecked.has(name.toLowerCase()) ? 'checked' : ''}>
        <span class="color-swatch" style="background:${escapeHtml(hex)}"></span>
        <span style="overflow:hidden;text-overflow:ellipsis">${escapeHtml(name)}</span>
      </label>
    `).join('');
  }

  function getFilteredCategories(type) {
    if (type === 'Silk Saree') {
      return ['Kanchipuram silk saree', 'Banarasi', 'Soft silks', 'Paithani', 'Bridal silks'];
    }
    if (type === 'Linen & Soft Silk Saree') {
      return ['Linen Saree', 'Soft silks'];
    }
    return ALL_CATEGORIES;
  }

  function getFilteredCollections(type) {
    if (type === 'Silk Saree') {
      return ['Premium Collection', 'Bridal Collection', 'Festive Heritage Collection', 'Master Weaver Heirloom Edition', 'Pure Handlooms'];
    }
    if (type === 'Linen & Soft Silk Saree') {
      return ['Linen & Soft Silk Edit', 'Pure Handlooms', 'Premium Collection'];
    }
    return CANONICAL_COLLECTIONS;
  }

  function renderCategoryAndCollectionFilters() {
    const cats = getFilteredCategories(selectedSareeType);
    const cols = getFilteredCollections(selectedSareeType);

    if ($('#categoryFilters')) {
      const prevCats = new Set(
        [...$('#categoryFilters').querySelectorAll('input:checked')].map(i => i.value)
      );
      if (initializedCategoryCheck && selectedCategory) {
        prevCats.add(selectedCategory);
        initializedCategoryCheck = false;
      }
      $('#categoryFilters').innerHTML = cats.map(name => `
        <label><input type="checkbox" value="${escapeHtml(name)}" ${prevCats.has(name) ? 'checked' : ''}> ${escapeHtml(name)}</label>
      `).join('');
      $('#categoryFilters').querySelectorAll('input').forEach(i => i.onchange = render);
    }

    if ($('#collectionFilters')) {
      const prevCols = new Set(
        [...$('#collectionFilters').querySelectorAll('input:checked')].map(i => i.value)
      );
      if (initializedCollectionCheck && selectedCollection) {
        prevCols.add(selectedCollection);
        initializedCollectionCheck = false;
      }
      $('#collectionFilters').innerHTML = cols.map(name => `
        <label><input type="checkbox" value="${escapeHtml(name)}" ${prevCols.has(name) ? 'checked' : ''}> ${escapeHtml(name)}</label>
      `).join('');
      $('#collectionFilters').querySelectorAll('input').forEach(i => i.onchange = render);
    }
  }

  function setSareeType(type) {
    selectedSareeType = normalizeSareeType(type);
    document.querySelectorAll('#sareeTypeTabs .saree-type-tab').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.type === selectedSareeType);
    });
    document.querySelectorAll('input[name="sareeTypeRadio"]').forEach(radio => {
      radio.checked = radio.value === selectedSareeType;
    });

    renderCategoryAndCollectionFilters();
    updatePageTitle();
    render();
  }

  function updatePageTitle() {
    if (!$('#collectionTitle')) return;
    if (selectedCategory) {
      $('#collectionTitle').textContent = selectedCategory;
    } else if (selectedCollection) {
      $('#collectionTitle').textContent = selectedCollection;
    } else if (selectedSareeType === 'Silk Saree') {
      $('#collectionTitle').textContent = 'Pure Silk Sarees';
    } else if (selectedSareeType === 'Linen & Soft Silk Saree') {
      $('#collectionTitle').textContent = 'Handwoven Linen & Soft Silk Sarees';
    } else {
      $('#collectionTitle').textContent = 'All Sarees';
    }
  }

  document.querySelectorAll('#sareeTypeTabs .saree-type-tab').forEach(btn => {
    btn.onclick = () => setSareeType(btn.dataset.type);
  });

  document.querySelectorAll('input[name="sareeTypeRadio"]').forEach(radio => {
    radio.onchange = () => setSareeType(radio.value);
  });

  function current() {
    let items = window.KPP_GET_PRODUCTS ? [...window.KPP_GET_PRODUCTS()] : [...(window.KPP_PRODUCTS || [])];

    if (isOffersMode) {
      const cfg = window.KPP_SITE_CONFIG || {};
      const offerItems = Array.isArray(cfg.offers?.items) ? cfg.offers.items : [];
      if (offerItems.length) {
        const offerMap = new Map(offerItems.map(o => [o.id, o]));
        items = items.filter(p => offerMap.has(p.id)).map(p => {
          const offer = offerMap.get(p.id);
          const baseMrp = Number(p.mrp || p.price || 0);
          const baseDisc = Number(p.discountPercent || p.discount_percent || 0);
          const extraDisc = Number(offer.offerDiscount || cfg.offers?.defaultDiscount || 30);
          const totalDisc = Math.min(95, baseDisc + extraDisc);
          const offerPrice = Math.round(baseMrp * (1 - totalDisc / 100));
          return {
            ...p,
            mrp: baseMrp,
            price: offerPrice,
            discountPercent: totalDisc,
            isSpecialOffer: true,
            extraOfferDiscount: extraDisc
          };
        });
      }
    }

    if (selectedSareeType) {
      items = items.filter(product => {
        const type = product.saree_type || (['Cotton sarees', 'Soft silks'].includes(product.category) ? 'Normal Saree' : 'Silk Saree');
        return type === selectedSareeType;
      });
    }

    const pickedCategories = [...document.querySelectorAll('#categoryFilters input:checked')].map(i => i.value.toLowerCase());
    if (pickedCategories.length) {
      items = items.filter(product => {
        const cat = String(product.category || '').toLowerCase();
        return pickedCategories.some(c => cat.includes(c) || c.includes(cat));
      });
    }

    const pickedCollections = [...document.querySelectorAll('#collectionFilters input:checked')].map(i => i.value.toLowerCase());
    if (pickedCollections.length) {
      items = items.filter(product => {
        const productCols = Array.isArray(product.collections) && product.collections.length
          ? product.collections.map(x => String(x || '').toLowerCase())
          : [String(product.collection || '').toLowerCase()];
        return pickedCollections.some(picked =>
          productCols.some(pc => pc === picked || pc.includes(picked) || picked.includes(pc))
        );
      });
    }

    const pickedColors = [...document.querySelectorAll('#colorFilters input:checked')].map(i => i.value.toLowerCase());
    if (pickedColors.length) {
      items = items.filter(product => pickedColors.includes(String(product.colour || '').toLowerCase()));
    }

    if ($('#inStock')?.checked) {
      items = items.filter(product => product.stock);
    }

    const min = Number($('#minPrice')?.value) || 0;
    const max = Number($('#maxPrice')?.value) || Infinity;
    items = items.filter(product => product.price == null || (product.price >= min && product.price <= max));

    const sort = $('#sortSelect')?.value;
    if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'price-low') items.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    if (sort === 'price-high') items.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
    if (sort === 'newest') {
      items.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    }

    return items;
  }

  function render() {
    const allTotal = (window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || [])).length;
    const items = current();

    if (isOffersMode && $('#collectionTitle')) {
      $('#collectionTitle').textContent = 'Special Offers & Curated Discounts';
    }

    if ($('#resultCount')) {
      $('#resultCount').textContent = `${items.length} ${items.length === 1 ? 'saree' : 'sarees'}`;
    }

    const noProductsEl = $('#noProducts');
    const noProductsMsg = $('#noProductsMsg');
    const clearBtn = $('#clearEmpty');
    if (noProductsEl) {
      noProductsEl.classList.toggle('hide', items.length > 0);
      if (allTotal === 0) {
        if (noProductsMsg) {
          noProductsMsg.textContent = window.__KPP_SUPABASE_PRODUCTS_LOADED
            ? 'Our handloom catalog is being freshly curated. New silk sarees added from the Store Desk will appear here right away.'
            : 'Loading handloom saree catalog...';
        }
        if (clearBtn) clearBtn.style.display = 'none';
      } else {
        if (noProductsMsg) noProductsMsg.textContent = 'No sarees match these filters.';
        if (clearBtn) clearBtn.style.display = 'inline-block';
      }
    }

    const grid = $('#productGrid');
    if (grid) {
      grid.innerHTML = items.map(product => {
        const subText = [
          product.colour,
          product.category || product.collection
        ].filter(Boolean).join(' · ');

        const priceHtml = window.KPP_PRICE_HTML
          ? window.KPP_PRICE_HTML(product)
          : `<strong>${window.KPP_FORMAT_PRICE(product.price)}</strong>`;

        return `
          <article class="product-card">
            <div class="product-visual">
              <a href="product.html?id=${encodeURIComponent(product.id)}" class="product-card-link" aria-label="View ${escapeHtml(product.name)}">
                <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy">
              </a>
              <button type="button" class="product-wish" data-wish-toggle="${escapeHtml(product.id)}" aria-label="Save ${escapeHtml(product.name)}">
                <svg viewBox="0 0 24 24" class="wish-heart-icon" fill="none" aria-hidden="true">
                  <path d="M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
            <div class="product-caption">
              <a href="product.html?id=${encodeURIComponent(product.id)}">
                <h3>${escapeHtml(product.name)}</h3>
              </a>
              <p>${escapeHtml(subText || product.subtitle || 'Pure Handloom')}</p>
              <div class="product-price">${priceHtml}</div>
              <div class="product-tag-row">
                <span class="product-type-badge">${escapeHtml(product.saree_type || 'Silk Saree')}</span>
              </div>
              <div class="product-card-actions">
                <button type="button" class="product-add-btn" data-add-cart="${escapeHtml(product.id)}">Add to bag</button>
                <button type="button" class="product-buy-now-btn" data-buy-now="${escapeHtml(product.id)}">Buy Now</button>
              </div>
            </div>
          </article>
        `;
      }).join('');
    }

    window.KPP_STORE?.update();
  }

  // Filter & toolbar controls
  $('#sortSelect')?.addEventListener('change', render);
  $('#columnsSelect')?.addEventListener('change', e => {
    const grid = $('#productGrid');
    if (!grid) return;
    grid.classList.remove('cols-2', 'cols-3', 'cols-4');
    if (e.target.value === '2') grid.classList.add('cols-2');
    else if (e.target.value === '3') grid.classList.add('cols-3');
  });
  $('#inStock')?.addEventListener('change', render);
  $('#minPrice')?.addEventListener('input', render);
  $('#maxPrice')?.addEventListener('input', render);
  $('#colorFilters')?.addEventListener('change', render);

  $('#resetFilters')?.addEventListener('click', () => {
    document.querySelectorAll('#filters input[type="checkbox"]').forEach(i => i.checked = false);
    if ($('#minPrice')) $('#minPrice').value = '';
    if ($('#maxPrice')) $('#maxPrice').value = '';
    selectedCategory = '';
    selectedCollection = '';
    setSareeType('');
  });

  $('#clearEmpty')?.addEventListener('click', () => {
    $('#resetFilters')?.click();
  });

  // Bind ALL [data-open-filter] triggers cleanly (both toolbar & mobile sticky bar)
  document.querySelectorAll('[data-open-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      $('#filters')?.classList.toggle('filter-open');
    });
  });
  $('#filterDone')?.addEventListener('click', () => {
    $('#filters')?.classList.remove('filter-open');
  });

  // Live DB / Site Config / Cross-Tab Synchronization
  document.addEventListener('kpp:products-updated', () => {
    renderColorFilters();
    render();
  });

  document.addEventListener('kpp:site-config-updated', () => {
    renderColorFilters();
    render();
  });

  try {
    const bc = new BroadcastChannel('kpp_sync_channel');
    bc.onmessage = (msg) => {
      if (msg.data?.type === 'PRODUCT_UPDATED' || msg.data?.type === 'SITE_CONSOLE_UPDATED') {
        window.KPP_STORE?.refreshProducts?.();
        window.KPP_STORE?.refreshSiteConfig?.();
      }
    };
  } catch (e) {}

  renderColorFilters();
  renderCategoryAndCollectionFilters();
  setSareeType(selectedSareeType);
})();
