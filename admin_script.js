
    const $ = s => document.querySelector(s);
    const status = (el, msg) => { if (el) el.textContent = msg; };
    const safeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
    const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n || 0));

    const ESSENTIAL_COLORS = [
      ['Red', '#b72632'], ['Crimson', '#9e1b32'], ['Maroon', '#6d1026'], ['Wine', '#541e29'],
      ['Pink', '#cf7d9b'], ['Rose', '#c87888'], ['Magenta', '#a82068'], ['Orange', '#da762d'],
      ['Coral', '#e06855'], ['Peach', '#efb296'], ['Yellow', '#d4b400'], ['Mustard', '#c39318'],
      ['Gold', '#b18b52'], ['Green', '#39704d'], ['Emerald', '#1e6b4a'], ['Olive', '#6b7a59'],
      ['Mint', '#8ec5a8'], ['Teal', '#348b8b'], ['Peacock Blue', '#1e6478'], ['Blue', '#4365a0'],
      ['Royal Blue', '#24468e'], ['Navy', '#273657'], ['Sky Blue', '#7aa9cf'], ['Purple', '#8060a0'],
      ['Lavender', '#a78ec3'], ['Brown', '#80533e'], ['Bronze', '#8c5a32'], ['Beige', '#d9c7a7'],
      ['Cream', '#f3ebd9'], ['Ivory', '#f8f3e9'], ['Black', '#282422'], ['Grey', '#7f7d79'],
      ['Silver', '#c0c2c9'], ['White', '#ffffff']
    ];

    const DEFAULT_SITE_CONFIG = {
      hero: {
        videoSrc: 'assets/kpp-intro-film-16.mp4',
        poster: 'assets/kpp-hero-temple.jpg'
      },
      festival: {
        badge: 'FESTIVAL EDIT · AUSPICIOUS CELEBRATIONS',
        title: 'A beginning wrapped in tradition.',
        description: 'Embrace the auspicious festival spirit with handwoven KPP silks. Masterfully woven on wooden pit looms with pure Silk Mark certified mulberry yarns and real gold-tested zari, honoring our century-old handloom heritage.',
        image: 'assets/kpp-festival-editorial.png',
        buttonText: 'Explore Festive Edit →',
        buttonLink: 'collection.html?category=Bridal+silks'
      },
      handloomSection: {
        kicker: 'Pure Handlooms · Linen & Soft Silks',
        title: 'Handwoven Linen & Soft Silk Sarees'
      },
      categories: [
        { name: 'Kanchipuram silk saree', subtitle: 'Heirloom Korvai Masterpiece', image: 'assets/story-kanchipuram.png', link: 'collection.html?category=Kanchipuram+silk+saree' },
        { name: 'Bridal silks', subtitle: 'Made for eternal vows', image: 'assets/kpp-festival-editorial.png', link: 'collection.html?category=Bridal+silks' },
        { name: 'Cotton sarees', subtitle: 'Everyday elegance, every thread', image: 'assets/kpp-banarasi-edit.jpg', link: 'collection.html?category=Cotton+sarees' },
        { name: 'Soft silks', subtitle: 'Light as a lovely thought', image: 'assets/kpp-modern-sarees.jpg', link: 'collection.html?category=Soft+silks' }
      ],
      offers: {
        enabled: false,
        name: 'Special Offers',
        subtitle: 'Curated discounts on pure handlooms',
        image: 'assets/kpp-banarasi-edit.jpg',
        link: 'collection.html?offers=true',
        defaultDiscount: 30,
        items: []
      },
      craft: {
        title: 'Made slowly.\nWorn for a lifetime.',
        description: 'There is a sacred rhythm to the handloom: the steady click-clack of the wooden shuttle, the gentle tension of silk threads, and the unbroken legacy of master weavers who have perfected their art over generations.',
        videoSrc: 'assets/kpp-intro-film-16.mp4',
        poster: 'assets/kpp-legacy-duo.png'
      }
    };

    let client = null;
    let currentUser = null;
    let adminRole = '';
    let catalogProducts = [];
    let customColors = [];
    let activeSiteConfig = JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG));
    let archivedInvoices = [];
    let migrationReady = true;

    try {
      if (window.KPP_SUPABASE && window.supabase) {
        client = window.supabase.createClient(KPP_SUPABASE.url, KPP_SUPABASE.anonKey);
      }
    } catch (e) {
      console.warn('Supabase initialization failed:', e);
    }

    const STOREFRONT_BASE = (window.location.port === '5501')
      ? `${window.location.protocol}//${window.location.hostname}:5500/`
      : '../kpp-silks-site/';

    document.querySelectorAll('[data-store-href]').forEach(el => {
      el.setAttribute('href', STOREFRONT_BASE + el.getAttribute('data-store-href'));
    });

    function resolveImgSrc(path) {
      if (!path) return STOREFRONT_BASE + 'assets/edit-one-model.png';
      if (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://')) return path;
      return STOREFRONT_BASE + path.replace(/^\/+/, '');
    }

    function broadcastSync(type, payload = {}) {
      try {
        const bc = new BroadcastChannel('kpp_sync_channel');
        bc.postMessage({ type, ...payload });
        bc.close();
      } catch (e) {}
    }

    // Compress image into JPEG Blob for reliable Supabase Storage upload
    function compressImageToBlob(file, maxWidth = 1100, quality = 0.82) {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const img = new Image();
          img.onload = () => {
            let width = img.width;
            let height = img.height;
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob(blob => resolve(blob || file), 'image/jpeg', quality);
          };
          img.onerror = () => resolve(file);
          img.src = e.target.result;
        };
        reader.onerror = () => resolve(file);
        reader.readAsDataURL(file);
      });
    }

    async function uploadMediaToBucket(file, folder = 'site-console') {
      if (!client) throw new Error('Supabase client not initialized.');
      const isVideo = String(file.type || '').startsWith('video/');
      const uploadBody = isVideo ? file : await compressImageToBlob(file);
      const ext = isVideo ? 'mp4' : 'jpg';
      const safeName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40) || 'media';
      const path = `${folder}/${Date.now()}-${safeName}.${ext}`;

      const { error } = await client.storage
        .from('kpp-product-media')
        .upload(path, uploadBody, {
          upsert: true,
          contentType: isVideo ? 'video/mp4' : 'image/jpeg'
        });

      if (error) throw new Error(error.message || 'Media upload failed');
      return client.storage.from('kpp-product-media').getPublicUrl(path).data.publicUrl;
    }

    // -------------------------------------------------------------
    // 1. Admin Auth & Verification against public.kpp_admin_members
    // -------------------------------------------------------------
    async function verifyAndEnterAdmin(sessionUser) {
      if (!client || !sessionUser) return false;
      const { data: member, error } = await client
        .from('kpp_admin_members')
        .select('role,email')
        .eq('user_id', sessionUser.id)
        .maybeSingle();

      if (error || !member || !['owner', 'admin', 'staff'].includes(member.role)) {
        await client.auth.signOut().catch(() => {});
        const notice = $('#adminSecureNotice');
        if (notice) {
          notice.classList.remove('hide');
          notice.innerHTML = `Account <strong>${safeHtml(sessionUser.email)}</strong> is signed in, but is not registered in <code>kpp_admin_members</code>. Update <code>kpp-silks-site/supabase/admin-attach.sql</code> with this email and run it once in the Supabase Dashboard SQL Editor.`;
        }
        status($('#loginStatus'), 'Access denied: not an authorized KPP admin member.');
        return false;
      }

      $('#adminSecureNotice')?.classList.add('hide');
      currentUser = sessionUser;
      adminRole = member.role;
      $('#loginCard').classList.add('hide');
      $('#adminApp').classList.remove('hide');
      $('#adminEmail').textContent = `${sessionUser.email} · Role: ${member.role.toUpperCase()} · Live Supabase Synced`;

      await refreshEverything();
      return true;
    }

    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!client?.auth) {
        status($('#loginStatus'), 'Supabase connection unavailable. Check your internet connection.');
        return;
      }
      const btn = $('#loginSubmitBtn');
      const f = new FormData(e.target);
      const email = String(f.get('email') || '').trim();
      const password = String(f.get('password') || '');
      if (btn) btn.disabled = true;
      status($('#loginStatus'), 'Authenticating with Supabase...');

      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (btn) btn.disabled = false;

      if (error || !data?.user) {
        status($('#loginStatus'), `Sign in failed: ${error?.message || 'Invalid credentials.'}`);
        return;
      }

      status($('#loginStatus'), 'Verifying KPP admin permissions...');
      await verifyAndEnterAdmin(data.user);
    };

    $('#signOut').onclick = async () => {
      if (client?.auth) await client.auth.signOut().catch(() => {});
      location.reload();
    };

    $('#refreshAllAdminBtn').onclick = async () => {
      $('#refreshAllAdminBtn').textContent = 'Syncing...';
      await refreshEverything();
      $('#refreshAllAdminBtn').textContent = 'Sync DB';
    };

    // Paint catalog immediately from local cache or public Supabase read
    loadCatalogProducts();

    if (client?.auth) {
      client.auth.getSession().then(({ data }) => {
        if (data?.session?.user) {
          verifyAndEnterAdmin(data.session.user);
        } else {
          loadSiteConfigFromDb();
        }
      }).catch(err => {
        console.error('getSession error:', err);
        loadSiteConfigFromDb();
      });
    } else {
      loadSiteConfigFromDb();
    }

    // -------------------------------------------------------------
    // 2. Load All DB State (Products, Site Config, Custom Colors)
    // -------------------------------------------------------------
    function getNextAutoSku() {
      let maxNum = 0;
      const existingSet = new Set();
      catalogProducts.forEach(p => {
        const raw = String(p?.sku ?? '').trim();
        if (raw) existingSet.add(raw);
        if (/^\d+$/.test(raw)) {
          const n = Number(raw);
          if (Number.isSafeInteger(n) && n > maxNum) maxNum = n;
        }
      });
      let next = maxNum + 1;
      if (next < 1) next = 1;
      while (existingSet.has(String(next))) next += 1;
      return String(next);
    }

    function refreshNextSkuField() {
      const editingId = $('#editingProductId')?.value;
      if (editingId) return;
      const nextSku = getNextAutoSku();
      const skuInput = $('#productSkuInput');
      const badge = $('#skuAutoBadge');
      if (skuInput) skuInput.value = nextSku;
      if (badge) badge.textContent = `Auto #${nextSku}`;
    }
    refreshNextSkuField();

    const SAREE_TYPE_CATEGORIES = {
      'Silk Saree': ['Kanchipuram silk saree', 'Bridal silks'],
      'Normal Saree': ['Cotton sarees', 'Soft silks']
    };

    function updateCategoryDropdownForSareeType(preferredCat = '') {
      const typeSelect = $('#productSareeType');
      const catSelect = $('#productCategory');
      if (!typeSelect || !catSelect) return;

      const currentType = typeSelect.value || 'Silk Saree';
      const validCats = SAREE_TYPE_CATEGORIES[currentType] || SAREE_TYPE_CATEGORIES['Silk Saree'];

      catSelect.innerHTML = validCats.map(cat => `
        <option value="${safeHtml(cat)}">${safeHtml(cat)}</option>
      `).join('');

      if (preferredCat && validCats.includes(preferredCat)) {
        catSelect.value = preferredCat;
      } else {
        catSelect.value = validCats[0];
      }
    }
    $('#productSareeType').onchange = () => updateCategoryDropdownForSareeType();

    async function refreshEverything() {
      try {
        await loadSiteConfigFromDb();
      } catch (err) {
        console.error('loadSiteConfigFromDb failed:', err);
      }
      try {
        await loadCatalogProducts();
      } catch (err) {
        console.error('loadCatalogProducts failed:', err);
      }
      try { updateCategoryDropdownForSareeType(); } catch (e) { console.error(e); }
      try { populateColorDropdown(); } catch (e) { console.error('populateColorDropdown failed:', e); }
      try { refreshNextSkuField(); } catch (e) { console.error('refreshNextSkuField failed:', e); }
      try { updateShowcaseCheckboxesState(); } catch (e) { console.error('updateShowcaseCheckboxesState failed:', e); }
      try { renderCatalogManager(); } catch (e) { console.error('renderCatalogManager failed:', e); }
      try { renderSiteConsoleShowcaseLists(); } catch (e) { console.error('renderSiteConsoleShowcaseLists failed:', e); }
      try { populateSiteConsoleForm(); } catch (e) { console.error('populateSiteConsoleForm failed:', e); }
    }

    async function loadSiteConfigFromDb() {
      if (!client) return;
      const { data, error } = await client
        .from('kpp_site_config')
        .select('config,custom_colors')
        .eq('id', 'main')
        .maybeSingle();

      if (error) {
        migrationReady = false;
        $('#schemaMigrationBanner')?.classList.remove('hide');
        return;
      }

      migrationReady = true;
      $('#schemaMigrationBanner')?.classList.add('hide');

      activeSiteConfig = JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG));
      if (data?.config && typeof data.config === 'object') {
        const src = data.config;
        if (src.hero) Object.assign(activeSiteConfig.hero, src.hero);
        if (src.festival) Object.assign(activeSiteConfig.festival, src.festival);
        if (src.handloomSection) Object.assign(activeSiteConfig.handloomSection, src.handloomSection);
        
        // Strict category cleanup: Filter out Paithani and Linen Saree, rename Banarasi -> Cotton sarees
        if (Array.isArray(src.categories) && src.categories.length) {
          const cleanCats = src.categories
            .filter(c => {
              const n = String(c?.name || '').toLowerCase();
              return !n.includes('paithani') && !n.includes('linen');
            })
            .map(c => {
              const n = String(c?.name || '').toLowerCase();
              if (n.includes('banaras')) {
                return {
                  ...c,
                  name: 'Cotton sarees',
                  subtitle: c.subtitle === 'Poetry in every thread' ? 'Everyday elegance, every thread' : (c.subtitle || 'Everyday elegance, every thread'),
                  link: 'collection.html?category=Cotton+sarees'
                };
              }
              return c;
            });

          const canon = DEFAULT_SITE_CONFIG.categories;
          activeSiteConfig.categories = canon.map(def => {
            const found = cleanCats.find(c => String(c?.name || '').toLowerCase() === def.name.toLowerCase());
            return found ? { ...def, ...found, name: def.name } : def;
          });

          // Auto-persist the cleaned 4 categories to Supabase if legacy categories existed
          if (cleanCats.length !== src.categories.length || src.categories.some(c => String(c.name).toLowerCase().includes('banaras'))) {
            if (client && migrationReady) {
              client.from('kpp_site_config').upsert({
                id: 'main',
                config: activeSiteConfig,
                updated_at: new Date().toISOString()
              }).catch(() => {});
            }
          }
        }

        if (src.offers) Object.assign(activeSiteConfig.offers, src.offers);
        if (src.craft) Object.assign(activeSiteConfig.craft, src.craft);
      }

      customColors = Array.isArray(data?.custom_colors) ? data.custom_colors : [];
      try {
        localStorage.setItem('kpp-site-console-config', JSON.stringify(activeSiteConfig));
        localStorage.setItem('kpp-custom-colors', JSON.stringify(customColors));
      } catch (e) {}
    }

    async function loadCatalogProducts() {
      // Paint from local cache first if available
      try {
        const cached = JSON.parse(localStorage.getItem('kpp-cached-products') || '[]');
        if (Array.isArray(cached) && cached.length && !catalogProducts.length) {
          catalogProducts = cached;
          const countEl = $('#catalogTotalCount');
          if (countEl) countEl.textContent = catalogProducts.length;
          renderCatalogManager();
        }
      } catch (e) {}

      if (!client) return;
      try {
        const { data, error } = await client
          .from('kpp_products')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) {
          console.warn('Could not load catalog from Supabase:', error);
          status($('#productStatus'), `Could not load catalog: ${error.message}`);
          return;
        }
        catalogProducts = Array.isArray(data) ? data : [];
        try { localStorage.setItem('kpp-cached-products', JSON.stringify(catalogProducts)); } catch (e) {}
        const countEl = $('#catalogTotalCount');
        if (countEl) countEl.textContent = catalogProducts.length;
        refreshNextSkuField();
        renderCatalogManager();
      } catch (err) {
        console.error('loadCatalogProducts exception:', err);
      }
    }

    async function persistCustomColorsToDb() {
      try { localStorage.setItem('kpp-custom-colors', JSON.stringify(customColors)); } catch (e) {}
      if (!client) throw new Error('Supabase client unavailable.');
      if (!migrationReady) throw new Error('Run SQL migration (kpp_site_config) first for global storefront sync.');
      const { error } = await client
        .from('kpp_site_config')
        .upsert({
          id: 'main',
          config: activeSiteConfig,
          custom_colors: customColors,
          updated_at: new Date().toISOString(),
          updated_by: currentUser?.id || null
        }, { onConflict: 'id' });
      if (error) throw new Error(error.message);
      broadcastSync('SITE_CONSOLE_UPDATED');
    }

    // -------------------------------------------------------------
    // 3. Pricing Auto-Calculation (MRP + Discount % -> Selling Price)
    // -------------------------------------------------------------
    function updatePricingCalculation() {
      const mrp = Math.max(0, Number($('#productMrpInput').value || 0));
      let disc = Number($('#productDiscountInput').value || 0);
      if (!Number.isFinite(disc) || disc < 0) disc = 0;
      if (disc > 99) disc = 99;
      const selling = mrp > 0 ? Math.round(mrp * (1 - disc / 100)) : 0;
      $('#productSellingInput').value = selling;

      const previewEl = $('#mrpPreviewHtml');
      if (!previewEl) return;
      if (mrp > selling && disc > 0) {
        const savings = mrp - selling;
        const pctStr = Number.isInteger(disc) ? disc : disc.toFixed(1).replace(/\.0$/, '');
        previewEl.innerHTML = `
          <strong class="kpp-price-selling">${money(selling)}</strong>
          <del class="kpp-price-mrp">${money(mrp)}</del>
          <span class="kpp-price-off">${pctStr}% OFF &middot; Save ${money(savings)}</span>
        `;
      } else {
        previewEl.innerHTML = `<strong class="kpp-price-selling">${money(selling)}</strong>`;
      }
    }
    $('#productMrpInput').addEventListener('input', updatePricingCalculation);
    $('#productDiscountInput').addEventListener('input', updatePricingCalculation);
    updatePricingCalculation();

    // -------------------------------------------------------------
    // 4. Colour Dropdown + Conditional "+ Create new color" Swatch
    // -------------------------------------------------------------
    function getAllAvailableColors() {
      const map = new Map();
      ESSENTIAL_COLORS.forEach(([name, hex]) => map.set(name.toLowerCase(), { name, hex }));
      customColors.forEach(c => {
        const name = Array.isArray(c) ? c[0] : c?.name;
        const hex = Array.isArray(c) ? c[1] : c?.hex;
        if (name) map.set(name.toLowerCase(), { name: name.trim(), hex: hex || '#8b3154' });
      });
      return [...map.values()];
    }

    function populateColorDropdown(preferredColorName = '') {
      const select = $('#productColorSelect');
      if (!select) return;
      const colors = getAllAvailableColors();
      const targetName = preferredColorName || $('#productColorNameHidden').value || colors[0]?.name || 'Red';

      select.innerHTML = colors.map(c => `
        <option value="${safeHtml(c.name)}" data-hex="${safeHtml(c.hex)}">${safeHtml(c.name)}</option>
      `).join('') + `<option value="__CREATE_NEW__">+ Create new color</option>`;

      const matched = colors.find(c => c.name.toLowerCase() === String(targetName).toLowerCase());
      if (matched) {
        select.value = matched.name;
      } else if (preferredColorName) {
        // Add temporary option for a product color not yet in palette
        const hex = $('#productColorHexHidden').value || '#8b3154';
        const opt = document.createElement('option');
        opt.value = preferredColorName;
        opt.dataset.hex = hex;
        opt.textContent = preferredColorName;
        select.insertBefore(opt, select.lastElementChild);
        select.value = preferredColorName;
      }
      syncSelectedColorState();
    }

    function syncSelectedColorState() {
      const select = $('#productColorSelect');
      const createBox = $('#createNewColorBox');
      const dot = $('#selectedColorPreviewDot');
      const val = select.value;

      if (val === '__CREATE_NEW__') {
        createBox.classList.remove('hide');
        dot.style.background = $('#newColorHexInput').value || '#8b3154';
        $('#newColorNameInput').focus();
      } else {
        createBox.classList.add('hide');
        const chosenOpt = select.options[select.selectedIndex];
        const hex = chosenOpt?.dataset?.hex || '#8b3154';
        $('#productColorNameHidden').value = val;
        $('#productColorHexHidden').value = hex;
        dot.style.background = hex;
      }
    }

    $('#productColorSelect').onchange = syncSelectedColorState;
    $('#newColorHexInput').addEventListener('input', () => {
      if ($('#productColorSelect').value === '__CREATE_NEW__') {
        $('#selectedColorPreviewDot').style.background = $('#newColorHexInput').value;
      }
    });

    async function addCustomColorFromSwatchBox() {
      const name = $('#newColorNameInput').value.trim();
      const hex = $('#newColorHexInput').value || '#8b3154';
      if (!name) {
        alert('Please type a name for the new colour.');
        $('#newColorNameInput').focus();
        return null;
      }

      customColors = customColors.filter(c => {
        const existingName = Array.isArray(c) ? c[0] : c?.name;
        return String(existingName || '').toLowerCase() !== name.toLowerCase();
      });
      customColors.push({ name, hex });

      try {
        await persistCustomColorsToDb();
      } catch (err) {
        status($('#productStatus'), `Saved colour locally (run SQL migration for global storefront sync): ${err.message}`);
      }

      populateColorDropdown(name);
      $('#newColorNameInput').value = '';
      $('#createNewColorBox').classList.add('hide');
      renderCustomColorsManager();
      return { name, hex };
    }

    $('#btnAddCustomColor').onclick = async () => {
      const btn = $('#btnAddCustomColor');
      btn.disabled = true;
      const added = await addCustomColorFromSwatchBox();
      btn.disabled = false;
      if (added) {
        status($('#productStatus'), `Colour "${added.name}" added to swatch palette & live site filters!`);
      }
    };

    $('#consoleAddColorBtn')?.addEventListener('click', async () => {
      const name = $('#consoleNewColorName')?.value.trim();
      const hex = $('#consoleNewColorHex')?.value || '#8b3154';
      if (!name) {
        alert('Please enter a colour name (e.g. Peacock Blue).');
        return;
      }
      customColors = customColors.filter(c => {
        const existingName = Array.isArray(c) ? c[0] : c?.name;
        return String(existingName || '').toLowerCase() !== name.toLowerCase();
      });
      customColors.push({ name, hex });
      try {
        await persistCustomColorsToDb();
        status($('#siteConsoleStatus'), `Colour swatch "${name}" added and synced to database!`);
      } catch (err) {
        status($('#siteConsoleStatus'), `Saved locally: ${err.message}`);
      }
      if ($('#consoleNewColorName')) $('#consoleNewColorName').value = '';
      populateColorDropdown();
      renderCustomColorsManager();
    });

    // -------------------------------------------------------------
    // 5. Max-8 Showcase Checkboxes + Validation
    // -------------------------------------------------------------
    function updateShowcaseCheckboxesState() {
      const editingId = $('#editingProductId').value;
      const editingProduct = catalogProducts.find(p => p.id === editingId);

      const top8List = catalogProducts.filter(p => p.show_in_top8);
      const hand8List = catalogProducts.filter(p => p.show_in_handloom8);

      const top8Count = top8List.length;
      const hand8Count = hand8List.length;

      const chkTop8 = $('#chkTop8');
      const chkHand8 = $('#chkHandloom8');
      const topBadge = $('#top8SlotsBadge');
      const handBadge = $('#handloom8SlotsBadge');

      const editingIsInTop8 = Boolean(editingProduct?.show_in_top8);
      const topFull = top8Count >= 8 && !editingIsInTop8;
      chkTop8.disabled = topFull;
      if (topFull) chkTop8.checked = false;
      $('#lblChkTop8').classList.toggle('is-disabled', topFull);
      topBadge.textContent = topFull ? `8/8 full` : `${top8Count}/8 used`;
      topBadge.classList.toggle('is-full', topFull);

      const editingIsInHand8 = Boolean(editingProduct?.show_in_handloom8);
      const handFull = hand8Count >= 8 && !editingIsInHand8;
      chkHand8.disabled = handFull;
      if (handFull) chkHand8.checked = false;
      $('#lblChkHandloom8').classList.toggle('is-disabled', handFull);
      handBadge.textContent = handFull ? `8/8 full` : `${hand8Count}/8 used`;
      handBadge.classList.toggle('is-full', handFull);
    }

    // -------------------------------------------------------------
    // 6. Auto-Fill Helpers & Upload / Edit Saree Handlers
    // -------------------------------------------------------------
    $('#aboutSareeSelect').onchange = (e) => {
      if (e.target.value) $('#aboutSareeText').value = e.target.value;
    };
    $('#productNotesSelect').onchange = (e) => {
      if (e.target.value) $('#productNotesText').value = e.target.value;
    };

    function resetProductFormToNew() {
      $('#editingProductId').value = '';
      $('#productFormHeading').textContent = 'Upload a Saree';
      $('#saveProductBtn').textContent = 'Save Saree to Database';
      $('#cancelEditBtn').classList.add('hide');
      $('#editingModeBanner')?.classList.add('hide');
      if ($('#editingBannerName')) $('#editingBannerName').textContent = '';
      if ($('#editingBannerSku')) $('#editingBannerSku').textContent = '';
      const photosStrip = $('#existingPhotosPreview');
      if (photosStrip) {
        photosStrip.innerHTML = '';
        photosStrip.classList.add('hide');
      }
      if ($('#existingBlousePreview')) {
        $('#existingBlousePreview').innerHTML = '';
        $('#existingBlousePreview').classList.add('hide');
      }
      if ($('#productBlouseImageUrlHidden')) $('#productBlouseImageUrlHidden').value = '';
      if ($('#productBlouseImageInput')) $('#productBlouseImageInput').value = '';
      $('#productForm').reset();
      if ($('#productOutOfStockInput')) $('#productOutOfStockInput').checked = false;
      document.querySelectorAll('#productCollectionsGroup input[type="checkbox"]').forEach((cb, i) => {
        cb.checked = i === 0;
      });
      updateCategoryDropdownForSareeType();
      populateColorDropdown('Red');
      updatePricingCalculation();
      updateShowcaseCheckboxesState();
      refreshNextSkuField();
    }

    $('#cancelEditBtn').onclick = () => resetProductFormToNew();
    if ($('#editingBannerCancelBtn')) $('#editingBannerCancelBtn').onclick = () => resetProductFormToNew();

    function startEditProduct(productId) {
      const p = catalogProducts.find(item => item.id === productId);
      if (!p) return;

      switchAdminTab('productPanel');

      $('#editingProductId').value = p.id;
      $('#productFormHeading').textContent = `Edit Saree: ${p.name}`;
      $('#saveProductBtn').textContent = 'Update Saree in Database';
      $('#cancelEditBtn').classList.remove('hide');

      $('#editingModeBanner')?.classList.remove('hide');
      if ($('#editingBannerName')) $('#editingBannerName').textContent = p.name || 'Saree';
      if ($('#editingBannerSku')) $('#editingBannerSku').textContent = p.sku ? `(SKU #${p.sku})` : '';

      // Dedicated Saree Type (Silk Saree vs Normal Saree) & Category pairing
      const pCat = String(p.category || '');
      let deducedType = p.saree_type;
      if (!deducedType || deducedType === 'Linen & Soft Silk Saree') {
        if (pCat === 'Cotton sarees' || pCat === 'Soft silks' || pCat.toLowerCase().includes('cotton') || pCat.toLowerCase().includes('soft') || pCat.toLowerCase().includes('linen')) {
          deducedType = 'Normal Saree';
        } else {
          deducedType = 'Silk Saree';
        }
      }
      $('#productSareeType').value = deducedType;
      updateCategoryDropdownForSareeType(pCat);

      $('#productNameInput').value = p.name || '';
      const existingSku = String(p.sku || '').trim() || getNextAutoSku();
      $('#productSkuInput').value = existingSku;
      if ($('#skuAutoBadge')) $('#skuAutoBadge').textContent = `SKU #${existingSku}`;

      // Preview existing dedicated blouse photo
      const existingBlouse = p.blouse_image_url || '';
      const blouseBox = $('#existingBlousePreview');
      if (blouseBox) {
        if (existingBlouse) {
          blouseBox.innerHTML = `
            <div style="display:flex;align-items:center;gap:10px">
              <img src="${resolveImgSrc(existingBlouse)}" style="width:48px;height:62px;object-fit:cover;border-radius:4px;border:1px solid #d4be9f">
              <span style="font-size:12px;color:var(--wine);font-weight:600">Current Blouse Photo (Kept unless you upload a replacement)</span>
            </div>
          `;
          blouseBox.classList.remove('hide');
        } else {
          blouseBox.innerHTML = '';
          blouseBox.classList.add('hide');
        }
      }
      if ($('#productBlouseImageUrlHidden')) $('#productBlouseImageUrlHidden').value = existingBlouse;
      if ($('#productBlouseImageInput')) $('#productBlouseImageInput').value = '';

      $('#productNameInput').value = p.name || '';
      const existingSku = String(p.sku || '').trim() || getNextAutoSku();
      $('#productSkuInput').value = existingSku;
      if ($('#skuAutoBadge')) $('#skuAutoBadge').textContent = `SKU #${existingSku}`;

      const pCols = Array.isArray(p.collections) && p.collections.length
        ? p.collections
        : [p.collection_name || 'Pure Handlooms'];
      document.querySelectorAll('#productCollectionsGroup input[type="checkbox"]').forEach(cb => {
        cb.checked = pCols.some(c => c.toLowerCase() === cb.value.toLowerCase());
      });

      const mrp = p.mrp_inr != null ? Number(p.mrp_inr) : Number(p.price_inr || 0);
      $('#productMrpInput').value = mrp;
      $('#productDiscountInput').value = p.discount_percent != null ? Number(p.discount_percent) : 0;
      updatePricingCalculation();

      $('#productColorHexHidden').value = p.colour_hex || '#8b3154';
      populateColorDropdown(p.colour || 'Red');

      $('#chkTop8').checked = Boolean(p.show_in_top8);
      $('#chkHandloom8').checked = Boolean(p.show_in_handloom8);
      updateShowcaseCheckboxesState();

      $('#productMaterialInput').value = p.material || '100% Pure Mulberry Silk';
      $('#productWeaveInput').value = p.weave || 'Traditional Handloom Korvai Pit Loom';
      $('#productLengthInput').value = p.saree_length || '6.3 metres (including 0.8m blouse piece)';
      $('#productBlouseInput').value = p.blouse_details || 'Included matching unstitched blouse piece with zari border';
      $('#productStockInput').value = p.stock_count ?? 1;
      if ($('#productOutOfStockInput')) $('#productOutOfStockInput').checked = Boolean(p.is_out_of_stock || (p.stock_count != null && Number(p.stock_count) <= 0));
      $('#productPublishedInput').checked = p.is_published !== false;
      $('#aboutSareeSelect').value = '';
      $('#productNotesSelect').value = '';
      $('#aboutSareeText').value = p.description || '';
      $('#productNotesText').value = p.care_instructions || '';
      $('#productImagesInput').value = '';

      const existingImgs = Array.isArray(p.image_urls) && p.image_urls.length
        ? p.image_urls
        : (p.image_url ? [p.image_url] : []);
      const photosStrip = $('#existingPhotosPreview');
      if (photosStrip) {
        if (existingImgs.length) {
          photosStrip.innerHTML = existingImgs.map((src, idx) =>
            `<img src="${resolveImgSrc(src)}" alt="Current photo ${idx + 1}" title="Current photo ${idx + 1} (kept unless you upload replacements)">`
          ).join('');
          photosStrip.classList.remove('hide');
        } else {
          photosStrip.innerHTML = '';
          photosStrip.classList.add('hide');
        }
      }

      renderCatalogManager();
      $('#productPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    $('#productForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!client) {
        status($('#productStatus'), 'Supabase client missing.');
        return;
      }

      // If "+ Create new color" was open with text typed, create and select it first
      if ($('#productColorSelect').value === '__CREATE_NEW__') {
        const added = await addCustomColorFromSwatchBox();
        if (!added) return;
      }

      const editingId = $('#editingProductId').value;
      const existing = editingId ? catalogProducts.find(p => p.id === editingId) : null;

      const selectedCollections = [...document.querySelectorAll('#productCollectionsGroup input[type="checkbox"]:checked')].map(cb => cb.value);
      if (!selectedCollections.length) {
        alert('Please tick at least one Collection checkbox.');
        return;
      }

      const name = $('#productNameInput').value.trim();
      let sku = existing ? (String(existing.sku || $('#productSkuInput').value || '').trim() || getNextAutoSku()) : getNextAutoSku();
      if (!existing) $('#productSkuInput').value = sku;
      const mrp = Math.max(0, Number($('#productMrpInput').value || 0));
      let discountPct = Math.min(99, Math.max(0, Number($('#productDiscountInput').value || 0)));
      const sellingPrice = Math.round(mrp * (1 - discountPct / 100));

      const wantTop8 = $('#chkTop8').checked && !$('#chkTop8').disabled;
      const wantHand8 = $('#chkHandloom8').checked && !$('#chkHandloom8').disabled;

      const btn = $('#saveProductBtn');
      btn.disabled = true;
      status($('#productStatus'), 'Uploading saree media & saving to Supabase...');

      try {
        const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'saree';
        const slug = existing?.slug || `${slugBase}-${Date.now().toString(36)}`;

        // 1. Upload saree photos (1 to 4 photos)
        const files = [...($('#productImagesInput').files || [])].filter(x => x.size > 0).slice(0, 4);
        let urls = [];

        if (files.length) {
          for (const file of files) {
            const pubUrl = await uploadMediaToBucket(file, `products/${slug}`);
            urls.push(pubUrl);
          }
        } else if (existing) {
          urls = Array.isArray(existing.image_urls) && existing.image_urls.length
            ? existing.image_urls.filter(u => u !== existing.blouse_image_url).slice(0, 4)
            : (existing.image_url ? [existing.image_url] : []);
        }

        // 2. Upload separate blouse photo if selected
        const blouseFile = $('#productBlouseImageInput')?.files?.[0];
        let blouseUrl = $('#productBlouseImageUrlHidden')?.value || existing?.blouse_image_url || '';
        if (blouseFile && blouseFile.size > 0) {
          status($('#productStatus'), 'Uploading dedicated blouse photo to Supabase storage...');
          blouseUrl = await uploadMediaToBucket(blouseFile, `products/${slug}/blouse`);
        }

        let finalImageUrls = [...urls];
        if (blouseUrl && !finalImageUrls.includes(blouseUrl)) {
          finalImageUrls.push(blouseUrl);
        }
        const primaryImg = finalImageUrls[0] || (existing?.image_url || 'assets/edit-one-model.png');

        const nextTop8Order = existing?.show_in_top8
          ? (existing.top8_order || 1)
          : (catalogProducts.filter(p => p.show_in_top8).reduce((m, p) => Math.max(m, Number(p.top8_order || 0)), 0) + 1);
        const nextHand8Order = existing?.show_in_handloom8
          ? (existing.handloom8_order || 1)
          : (catalogProducts.filter(p => p.show_in_handloom8).reduce((m, p) => Math.max(m, Number(p.handloom8_order || 0)), 0) + 1);

        const dbRow = {
          slug,
          sku,
          name,
          saree_type: $('#productSareeType').value || 'Silk Saree',
          collection_name: selectedCollections[0],
          collections: selectedCollections,
          category: $('#productCategory').value,
          mrp_inr: mrp,
          discount_percent: discountPct,
          price_inr: sellingPrice,
          colour: $('#productColorNameHidden').value || 'Classic Silk',
          colour_hex: $('#productColorHexHidden').value || '#8b3154',
          material: $('#productMaterialInput').value.trim() || '100% Pure Mulberry Silk',
          weave: $('#productWeaveInput').value.trim() || 'Traditional Handloom',
          saree_length: $('#productLengthInput').value.trim() || '6.3 metres',
          blouse_details: $('#productBlouseInput').value.trim() || 'Unstitched matching blouse piece included',
          description: $('#aboutSareeText').value.trim(),
          care_instructions: $('#productNotesText').value.trim() || 'Silk Mark certified pure handloom quality.',
          stock_count: Math.max(0, Number($('#productStockInput').value || 0)),
          is_out_of_stock: Boolean($('#productOutOfStockInput')?.checked),
          blouse_image_url: blouseUrl || null,
          image_url: primaryImg,
          image_urls: finalImageUrls.length ? finalImageUrls : [primaryImg],
          is_published: $('#productPublishedInput').checked,
          show_in_top8: wantTop8,
          top8_order: wantTop8 ? nextTop8Order : 0,
          show_in_handloom8: wantHand8,
          handloom8_order: wantHand8 ? nextHand8Order : 0,
          updated_at: new Date().toISOString()
        };

        if (!existing) {
          dbRow.created_by = currentUser?.id || null;
          let { error } = await client.from('kpp_products').insert(dbRow);
          if (error && (error.code === '23505' || /duplicate key|unique/i.test(error.message || '')) && /sku/i.test(error.message || '')) {
            await loadCatalogProducts();
            sku = getNextAutoSku();
            dbRow.sku = sku;
            const retry = await client.from('kpp_products').insert(dbRow);
            error = retry.error;
          }
          if (error) throw new Error(error.message);
        } else {
          const { error } = await client.from('kpp_products').update(dbRow).eq('id', existing.id);
          if (error) throw new Error(error.message);
        }

        await loadCatalogProducts();
        updateShowcaseCheckboxesState();
        renderSiteConsoleShowcaseLists();
        broadcastSync('PRODUCT_UPDATED');

        $('#productStatus').innerHTML = `<span style="color:#2e7d32;font-weight:600">&#10004; Saree "${safeHtml(name)}" (SKU #${safeHtml(dbRow.sku)}) ${existing ? 'updated' : 'saved'} in database (${money(sellingPrice)}${discountPct > 0 ? `, ${discountPct}% OFF MRP ${money(mrp)}` : ''})!</span> <a href="${safeHtml(STOREFRONT_BASE)}collection.html" target="_blank" rel="noopener" style="color:var(--gold);text-decoration:underline;font-weight:600;margin-left:8px">View live on storefront &rarr;</a>`;
        resetProductFormToNew();
        renderCatalogManager();
      } catch (err) {
        status($('#productStatus'), `Save failed: ${err.message}`);
      } finally {
        btn.disabled = false;
      }
    };

    // -------------------------------------------------------------
    // 7. Catalog Management Cards & Delete All DB Sarees
    // -------------------------------------------------------------
    function renderCatalogManager() {
      const container = $('#adminCatalogList');
      if (!container) return;

      $('#catalogTotalCount').textContent = catalogProducts.length;

      if (!catalogProducts.length) {
        container.innerHTML = `<div style="grid-column:1/-1;padding:28px;text-align:center;color:var(--muted);background:#faf6f0;border:1px dashed #d8c6b2;border-radius:6px">Database is empty. Add your first real saree using the form above!</div>`;
        return;
      }

      const q = ($('#adminCatalogSearch')?.value || '').trim().toLowerCase();
      const catFilter = ($('#adminCatalogCategoryFilter')?.value || '').trim().toLowerCase();
      const activeEditId = $('#editingProductId')?.value || '';

      const filtered = catalogProducts.filter(p => {
        if (catFilter && String(p.category || '').toLowerCase() !== catFilter) return false;
        if (!q) return true;
        const haystack = [
          p.name,
          p.sku,
          p.colour,
          p.category,
          p.saree_type,
          p.collection_name,
          ...(Array.isArray(p.collections) ? p.collections : [])
        ].join(' ').toLowerCase();
        return haystack.includes(q);
      });

      if (!filtered.length) {
        container.innerHTML = `
          <div style="grid-column:1/-1;padding:24px;text-align:center;color:var(--muted);background:#faf6f0;border:1px dashed #d8c6b2;border-radius:6px">
            <p style="margin:0 0 10px">No sarees match your current search or category filter.</p>
            <button type="button" class="mini-btn" id="clearCatalogFilterBtn">Clear Search &amp; Filters</button>
          </div>
        `;
        const clearBtn = $('#clearCatalogFilterBtn');
        if (clearBtn) {
          clearBtn.onclick = () => {
            if ($('#adminCatalogSearch')) $('#adminCatalogSearch').value = '';
            if ($('#adminCatalogCategoryFilter')) $('#adminCatalogCategoryFilter').value = '';
            renderCatalogManager();
          };
        }
        return;
      }

      container.innerHTML = filtered.map(p => {
        const mrp = p.mrp_inr != null ? Number(p.mrp_inr) : Number(p.price_inr || 0);
        const price = Number(p.price_inr || 0);
        const disc = Number(p.discount_percent || 0);
        const cols = Array.isArray(p.collections) && p.collections.length ? p.collections.join(', ') : p.collection_name;
        const isEditingThis = activeEditId && p.id === activeEditId;
        return `
          <div class="catalog-admin-item${isEditingThis ? ' is-editing' : ''}">
            <img src="${resolveImgSrc(p.image_url)}" alt="${safeHtml(p.name)}">
            <div class="catalog-admin-body">
              <h4>${safeHtml(p.name)}</h4>
              <div style="font-size:12px;color:var(--muted)">
                ${safeHtml(p.colour || '')} &middot; ${safeHtml(p.category || '')}<br>
                <small>SKU #${safeHtml(p.sku)}</small>
              </div>
              <div style="font-size:13px">
                <strong style="color:var(--wine)">${money(price)}</strong>
                ${disc > 0 && mrp > price ? `<del style="color:#8c7d72;margin-left:5px">${money(mrp)}</del> <span class="kpp-price-off" style="margin-left:4px">${disc}% OFF</span>` : ''}
              </div>
              <div class="catalog-admin-badges">
                ${(p.is_out_of_stock || (p.stock_count != null && Number(p.stock_count) <= 0)) ? '<span class="catalog-mini-badge" style="background:#fee2e2;color:#991b1b;border-color:#fca5a5;font-weight:700">Out of Stock &middot; "Notify Me" active</span>' : '<span class="catalog-mini-badge" style="background:#ecfdf5;color:#065f46;border-color:#a7f3d0;font-weight:600">In Stock</span>'}
                ${p.blouse_image_url ? '<span class="catalog-mini-badge" style="background:#fef3c7;color:#92400e;border-color:#fde68a;font-weight:600">Blouse Photo Uploaded</span>' : ''}
                ${p.is_published === false ? '<span class="catalog-mini-badge is-draft">Draft</span>' : '<span class="catalog-mini-badge">Published</span>'}
                ${p.show_in_top8 ? `<span class="catalog-mini-badge is-top8">Top 8 #${p.top8_order || '-'}</span>` : ''}
                ${p.show_in_handloom8 ? `<span class="catalog-mini-badge is-top8">Handwoven 8 #${p.handloom8_order || '-'}</span>` : ''}
                ${cols ? `<span class="catalog-mini-badge">${safeHtml(cols)}</span>` : ''}
              </div>
              <div class="catalog-admin-actions" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                <button type="button" class="mini-btn edit-primary" data-edit-prod="${safeHtml(p.id)}">&#9998; Edit Saree</button>
                <button type="button" class="mini-btn" data-toggle-oos="${safeHtml(p.id)}" style="${p.is_out_of_stock ? 'background:#ecfdf5;color:#065f46;border-color:#a7f3d0;font-weight:700' : 'background:#fff1f2;color:#be123c;border-color:#fecdd3;font-weight:700'}" title="Toggle Out of Stock (Replaces Buy Now with Notify Me on website)">
                  ${p.is_out_of_stock ? '&#10004; Mark as In Stock' : '&#9888; Mark as Out of Stock'}
                </button>
                <a class="mini-btn" href="${safeHtml(STOREFRONT_BASE)}product.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">View</a>
                <button type="button" class="mini-btn" data-toggle-pub="${safeHtml(p.id)}">${p.is_published === false ? 'Publish' : 'Unpublish'}</button>
                <button type="button" class="mini-btn danger" data-del-prod="${safeHtml(p.id)}">Delete</button>
              </div>
            </div>
          </div>
        `;
      }).join('');

      container.querySelectorAll('[data-edit-prod]').forEach(btn => {
        btn.onclick = () => startEditProduct(btn.dataset.editProd);
      });

      container.querySelectorAll('[data-toggle-oos]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.toggleOos;
          const p = catalogProducts.find(x => x.id === id);
          if (!p) return;
          btn.disabled = true;
          const newOos = !p.is_out_of_stock;
          const { error } = await client.from('kpp_products').update({ is_out_of_stock: newOos }).eq('id', id);
          if (error) alert(error.message);
          await loadCatalogProducts();
          renderCatalogManager();
          broadcastSync('PRODUCT_UPDATED');
        };
      });

      container.querySelectorAll('[data-toggle-pub]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.togglePub;
          const p = catalogProducts.find(x => x.id === id);
          if (!p) return;
          btn.disabled = true;
          const { error } = await client.from('kpp_products').update({ is_published: p.is_published === false }).eq('id', id);
          if (error) alert(error.message);
          await loadCatalogProducts();
          renderCatalogManager();
          broadcastSync('PRODUCT_UPDATED');
        };
      });

      container.querySelectorAll('[data-del-prod]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.delProd;
          const p = catalogProducts.find(x => x.id === id);
          if (!p || !confirm(`Delete "${p.name}" permanently from database?`)) return;
          const { error } = await client.from('kpp_products').delete().eq('id', id);
          if (error) { alert(error.message); return; }
          if ($('#editingProductId').value === id) resetProductFormToNew();
          await loadCatalogProducts();
          updateShowcaseCheckboxesState();
          renderCatalogManager();
          renderSiteConsoleShowcaseLists();
          broadcastSync('PRODUCT_UPDATED');
        };
      });
    }

    $('#adminCatalogSearch')?.addEventListener('input', renderCatalogManager);
    $('#adminCatalogCategoryFilter')?.addEventListener('change', renderCatalogManager);

    $('#btnResetDatabase').onclick = async () => {
      if (!client) return;
      if (!confirm('Are you sure you want to permanently DELETE ALL sarees from the database? This cannot be undone.')) return;
      status($('#productStatus'), 'Clearing database products...');
      const { error } = await client.from('kpp_products').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) {
        status($('#productStatus'), `Delete failed: ${error.message}`);
        return;
      }
      await loadCatalogProducts();
      resetProductFormToNew();
      renderCatalogManager();
      renderSiteConsoleShowcaseLists();
      broadcastSync('PRODUCT_UPDATED');
      status($('#productStatus'), 'All database sarees removed. Ready for fresh uploads!');
    };

    // -------------------------------------------------------------
    // 8. Site Console: Top 8 & Handwoven 8 Reorder/Remove + Media Uploads
    // -------------------------------------------------------------
    async function reorderShowcaseGroup(kind, orderedIds) {
      const flagCol = kind === 'top8' ? 'show_in_top8' : 'show_in_handloom8';
      const orderCol = kind === 'top8' ? 'top8_order' : 'handloom8_order';
      for (let i = 0; i < orderedIds.length; i++) {
        await client.from('kpp_products')
          .update({ [flagCol]: true, [orderCol]: i + 1 })
          .eq('id', orderedIds[i]);
      }
      await loadCatalogProducts();
      updateShowcaseCheckboxesState();
      renderCatalogManager();
      renderSiteConsoleShowcaseLists();
      broadcastSync('PRODUCT_UPDATED');
    }

    async function removeFromShowcaseGroup(kind, id) {
      const flagCol = kind === 'top8' ? 'show_in_top8' : 'show_in_handloom8';
      const orderCol = kind === 'top8' ? 'top8_order' : 'handloom8_order';
      await client.from('kpp_products')
        .update({ [flagCol]: false, [orderCol]: 0 })
        .eq('id', id);

      // Re-index remaining slots 1..N
      const remaining = catalogProducts
        .filter(p => p.id !== id && p[flagCol])
        .sort((a, b) => (a[orderCol] || 999) - (b[orderCol] || 999));
      for (let i = 0; i < remaining.length; i++) {
        await client.from('kpp_products')
          .update({ [orderCol]: i + 1 })
          .eq('id', remaining[i].id);
      }

      await loadCatalogProducts();
      updateShowcaseCheckboxesState();
      renderCatalogManager();
      renderSiteConsoleShowcaseLists();
      broadcastSync('PRODUCT_UPDATED');
      status($('#siteConsoleStatus'), 'Removed from showcase & automatically re-enabled upload checkbox!');
    }

    function renderShowcaseSlotEditor(kind, listId, countId, addBarId, addSelectId) {
      const flagCol = kind === 'top8' ? 'show_in_top8' : 'show_in_handloom8';
      const orderCol = kind === 'top8' ? 'top8_order' : 'handloom8_order';

      const activeItems = catalogProducts
        .filter(p => p[flagCol])
        .sort((a, b) => (a[orderCol] || 999) - (b[orderCol] || 999))
        .slice(0, 8);

      const countEl = $(countId);
      if (countEl) {
        countEl.textContent = `${activeItems.length}/8`;
        countEl.classList.toggle('is-full', activeItems.length >= 8);
      }

      const unpinned = catalogProducts.filter(p => !p[flagCol]);
      const addBar = $(addBarId);
      const addSelect = $(addSelectId);
      if (addBar && addSelect) {
        addBar.classList.toggle('hide', activeItems.length >= 8 || unpinned.length === 0);
        addSelect.innerHTML = unpinned.map(p => `<option value="${safeHtml(p.id)}">#${safeHtml(p.sku || '-')} &middot; ${safeHtml(p.name)} (${money(p.price_inr)})</option>`).join('');
      }

      const listEl = $(listId);
      if (!listEl) return;
      if (!activeItems.length) {
        listEl.innerHTML = `<div style="padding:16px;background:#faf6f0;border:1px dashed #d8c7b3;border-radius:6px;color:var(--muted);font-size:13px">No sarees assigned yet (${catalogProducts.length ? 'use the dropdown above or tick the checkbox while uploading/editing a saree' : 'upload sarees first'}).</div>`;
        return;
      }

      listEl.innerHTML = activeItems.map((p, idx) => `
        <div class="showcase-slot-row">
          <div class="showcase-slot-num">${idx + 1}</div>
          <img src="${resolveImgSrc(p.image_url)}" alt="${safeHtml(p.name)}">
          <div class="showcase-slot-info">
            <strong>${safeHtml(p.name)}</strong>
            <small>SKU #${safeHtml(p.sku || '-')} &middot; ${safeHtml(p.category)} &middot; ${money(p.price_inr)}</small>
          </div>
          <div class="showcase-slot-controls">
            <button type="button" class="mini-btn edit-primary" data-edit-slot="${safeHtml(p.id)}" title="Edit saree details, MRP, photos or colours">&#9998; Edit</button>
            <button type="button" class="mini-btn" data-move="up" data-kind="${kind}" data-id="${safeHtml(p.id)}" ${idx === 0 ? 'disabled' : ''}>&uarr;</button>
            <button type="button" class="mini-btn" data-move="down" data-kind="${kind}" data-id="${safeHtml(p.id)}" ${idx === activeItems.length - 1 ? 'disabled' : ''}>&darr;</button>
            <button type="button" class="mini-btn danger" data-remove-slot="${kind}" data-id="${safeHtml(p.id)}">Remove</button>
          </div>
        </div>
      `).join('');

      listEl.querySelectorAll('[data-edit-slot]').forEach(btn => {
        btn.onclick = () => startEditProduct(btn.dataset.editSlot);
      });

      listEl.querySelectorAll('[data-move]').forEach(btn => {
        btn.onclick = async () => {
          const ids = activeItems.map(x => x.id);
          const pos = ids.indexOf(btn.dataset.id);
          const swapPos = btn.dataset.move === 'up' ? pos - 1 : pos + 1;
          if (pos < 0 || swapPos < 0 || swapPos >= ids.length) return;
          [ids[pos], ids[swapPos]] = [ids[swapPos], ids[pos]];
          await reorderShowcaseGroup(kind, ids);
        };
      });

      listEl.querySelectorAll('[data-remove-slot]').forEach(btn => {
        btn.onclick = async () => {
          btn.disabled = true;
          await removeFromShowcaseGroup(kind, btn.dataset.id);
        };
      });
    }

    function renderSiteConsoleShowcaseLists() {
      const quickBar = $('#consoleQuickEditBar');
      const quickSelect = $('#consoleQuickEditSelect');
      const quickBtn = $('#consoleQuickEditBtn');
      if (quickBar && quickSelect) {
        if (!catalogProducts.length) {
          quickBar.classList.add('hide');
          quickSelect.innerHTML = '';
          if (quickBtn) quickBtn.disabled = true;
        } else {
          quickBar.classList.remove('hide');
          quickSelect.innerHTML = catalogProducts.map(p =>
            `<option value="${safeHtml(p.id)}">#${safeHtml(p.sku || '-')} &middot; ${safeHtml(p.name)} (${money(p.price_inr)})</option>`
          ).join('');
          if (quickBtn) quickBtn.disabled = false;
        }
      }

      renderShowcaseSlotEditor('top8', '#consoleTop8List', '#consoleTop8Count', '#consoleTop8AddBar', '#consoleTop8AddSelect');
      renderShowcaseSlotEditor('handloom8', '#consoleHandloom8List', '#consoleHandloom8Count', '#consoleHandloom8AddBar', '#consoleHandloom8AddSelect');
      renderCustomColorsManager();
    }

    if ($('#consoleQuickEditBtn')) {
      $('#consoleQuickEditBtn').onclick = () => {
        const id = $('#consoleQuickEditSelect')?.value;
        if (id) startEditProduct(id);
      };
    }

    $('#consoleTop8AddBtn').onclick = async () => {
      const id = $('#consoleTop8AddSelect').value;
      if (!id) return;
      const current = catalogProducts.filter(p => p.show_in_top8).sort((a, b) => (a.top8_order || 999) - (b.top8_order || 999)).map(x => x.id);
      if (current.length >= 8) return;
      current.push(id);
      await reorderShowcaseGroup('top8', current);
    };

    $('#consoleHandloom8AddBtn').onclick = async () => {
      const id = $('#consoleHandloom8AddSelect').value;
      if (!id) return;
      const current = catalogProducts.filter(p => p.show_in_handloom8).sort((a, b) => (a.handloom8_order || 999) - (b.handloom8_order || 999)).map(x => x.id);
      if (current.length >= 8) return;
      current.push(id);
      await reorderShowcaseGroup('handloom8', current);
    };

    function renderCustomColorsManager() {
      const container = $('#consoleCustomColorsList');
      if (!container) return;
      if (!customColors.length) {
        container.innerHTML = `<span style="font-size:12px;color:var(--muted)">No custom colours created yet. Create one using "+ Create new color" inside Upload a Saree.</span>`;
        return;
      }
      container.innerHTML = customColors.map((c, i) => {
        const name = Array.isArray(c) ? c[0] : c?.name;
        const hex = Array.isArray(c) ? c[1] : c?.hex;
        return `
          <span class="custom-color-chip">
            <i style="background:${safeHtml(hex || '#8b3154')}"></i>
            <span>${safeHtml(name)}</span>
            <button type="button" data-del-color="${i}" title="Remove custom colour">&times;</button>
          </span>
        `;
      }).join('');

      container.querySelectorAll('[data-del-color]').forEach(btn => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.delColor);
          customColors.splice(idx, 1);
          try {
            await persistCustomColorsToDb();
            status($('#siteConsoleStatus'), 'Custom colour removed & synced to storefront.');
          } catch (err) {
            status($('#siteConsoleStatus'), `Removed locally (run SQL migration for DB sync): ${err.message}`);
          }
          populateColorDropdown();
          renderCustomColorsManager();
        };
      });
    }

    function populateSiteConsoleForm() {
      $('#handloomKickerVal').value = activeSiteConfig.handloomSection?.kicker || 'Pure Handlooms · Linen & Soft Silks';
      $('#handloomTitleVal').value = activeSiteConfig.handloomSection?.title || 'Handwoven Linen & Soft Silk Sarees';

      $('#heroPosterPreview').src = resolveImgSrc(activeSiteConfig.hero.poster);
      $('#heroPosterVal').value = activeSiteConfig.hero.poster;
      $('#heroVideoSrcVal').value = activeSiteConfig.hero.videoSrc;

      $('#festImagePreview').src = resolveImgSrc(activeSiteConfig.festival.image);
      $('#festImageVal').value = activeSiteConfig.festival.image;
      $('#festBadgeVal').value = activeSiteConfig.festival.badge;
      $('#festTitleVal').value = activeSiteConfig.festival.title;
      $('#festDescVal').value = activeSiteConfig.festival.description;
      $('#festBtnTextVal').value = activeSiteConfig.festival.buttonText;
      $('#festBtnLinkVal').value = activeSiteConfig.festival.buttonLink;

      // Offers Section Form Population (Item 4)
      if (!activeSiteConfig.offers) {
        activeSiteConfig.offers = { enabled: false, name: 'Special Offers', subtitle: 'Curated discounts on pure handlooms', image: 'assets/kpp-banarasi-edit.jpg', link: 'collection.html?offers=true', defaultDiscount: 30, items: [] };
      }
      $('#offersToggleVal').checked = Boolean(activeSiteConfig.offers.enabled);
      $('#offersNameVal').value = activeSiteConfig.offers.name || 'Special Offers';
      $('#offersSubtitleVal').value = activeSiteConfig.offers.subtitle || 'Curated discounts on pure handlooms';
      $('#offersImageVal').value = activeSiteConfig.offers.image || 'assets/kpp-banarasi-edit.jpg';
      $('#offersImagePreview').src = resolveImgSrc(activeSiteConfig.offers.image || 'assets/kpp-banarasi-edit.jpg');
      $('#offersDefaultDiscountVal').value = activeSiteConfig.offers.defaultDiscount || 30;
      renderOffersItemsList();

      $('#offersToggleVal').onchange = (e) => {
        activeSiteConfig.offers.enabled = e.target.checked;
        renderOffersItemsList();
      };

      $('#offersAddBtn').onclick = () => {
        const prodId = $('#offersAddSelect').value;
        if (!prodId) return;
        const p = catalogProducts.find(x => x.id === prodId);
        if (!p) return;
        const extraDisc = Math.min(90, Math.max(1, Number($('#offersAddDiscount').value || 30)));
        if (!Array.isArray(activeSiteConfig.offers.items)) activeSiteConfig.offers.items = [];
        activeSiteConfig.offers.items.push({
          id: p.id,
          name: p.name,
          sku: p.sku || '',
          mrp: p.mrp_inr != null ? Number(p.mrp_inr) : Number(p.price_inr || 0),
          baseDiscount: Number(p.discount_percent || 0),
          offerDiscount: extraDisc,
          image_url: p.image_url || 'assets/edit-one-model.png'
        });
        renderOffersItemsList();
      };

      $('#categoryCardsContainer').innerHTML = activeSiteConfig.categories.map((cat, idx) => `
        <div class="showcase-card-admin">
          <h3>${safeHtml(cat.name)}</h3>
          <img id="catThumb_${idx}" class="showcase-preview-thumb" src="${resolveImgSrc(cat.image)}" alt="${safeHtml(cat.name)}">
          <div class="upload-box">
            <label class="upload-btn-label">
              <span>Upload Category Image</span>
              <input type="file" accept="image/*" class="cat-file-input" data-index="${idx}">
            </label>
          </div>
          <input type="hidden" id="catImageVal_${idx}" value="${safeHtml(cat.image)}">
          <label>Subtitle Tagline
            <input id="catSubVal_${idx}" value="${safeHtml(cat.subtitle)}">
          </label>
        </div>
      `).join('');

      $('#craftPosterPreview').src = resolveImgSrc(activeSiteConfig.craft.poster);
      $('#craftPosterVal').value = activeSiteConfig.craft.poster;
      $('#craftVideoSrcVal').value = activeSiteConfig.craft.videoSrc;
      $('#craftTitleVal').value = activeSiteConfig.craft.title;
      $('#craftDescVal').value = activeSiteConfig.craft.description;

      attachConsoleUploadListeners();
    }

    function renderOffersItemsList() {
      const listEl = $('#offersItemsList');
      const addSelect = $('#offersAddSelect');
      const badge = $('#offersStatusBadge');
      const statusText = $('#offersActiveStatusText');
      const isEnabled = Boolean(activeSiteConfig.offers?.enabled);

      if (badge) {
        badge.textContent = isEnabled ? 'ON' : 'OFF';
        badge.classList.toggle('is-full', isEnabled);
      }
      if (statusText) {
        statusText.textContent = isEnabled ? 'ON — Visible on Site (Right Before Kanchipuram)' : 'OFF — Hidden on Site';
        statusText.style.background = isEnabled ? '#ecfdf5' : '#fde8e8';
        statusText.style.color = isEnabled ? '#065f46' : '#c0392b';
      }

      const offerItems = Array.isArray(activeSiteConfig.offers?.items) ? activeSiteConfig.offers.items : [];
      const offerIds = new Set(offerItems.map(x => x.id));

      if (addSelect) {
        const available = catalogProducts.filter(p => !offerIds.has(p.id));
        addSelect.innerHTML = available.length
          ? available.map(p => `<option value="${safeHtml(p.id)}">#${safeHtml(p.sku || '-')} · ${safeHtml(p.name)} (${money(p.price_inr)})</option>`).join('')
          : '<option value="">All sarees currently added to offers</option>';
      }

      if (!listEl) return;
      if (!offerItems.length) {
        listEl.innerHTML = `<div style="padding:12px;background:#fff;border:1px dashed #d8c8b6;border-radius:4px;color:var(--muted);font-size:12px;text-align:center">No sarees added to the offers list yet. Select a saree above and click "+ Add to Offers".</div>`;
        return;
      }

      listEl.innerHTML = offerItems.map((item, idx) => {
        const mrp = Number(item.mrp || item.mrp_inr || 0);
        const baseDisc = Number(item.baseDiscount ?? item.discount_percent ?? 0);
        const offerDisc = Number(item.offerDiscount || 30);
        const totalDisc = Math.min(95, baseDisc + offerDisc);
        const finalPrice = Math.round(mrp * (1 - totalDisc / 100));

        return `
          <div class="showcase-slot-row" style="background:#fff;border:1px solid #ebd9c8;padding:10px;border-radius:5px">
            <div class="showcase-slot-num" style="background:#b78a4d;color:#fff">${idx + 1}</div>
            <img src="${resolveImgSrc(item.image_url || item.image)}" alt="${safeHtml(item.name)}">
            <div class="showcase-slot-info" style="flex:1">
              <strong>${safeHtml(item.name)}</strong>
              <div style="font-size:11px;color:#7a6657;margin-top:2px">
                MRP: <strong>${money(mrp)}</strong> &middot; Base Disc: ${baseDisc}% + Offer Disc: <strong style="color:#b72632">${offerDisc}%</strong>
              </div>
              <div style="font-size:12px;margin-top:3px">
                <span style="color:#b72632;font-weight:700">${totalDisc}% Total OFF</span> &rarr; Special Offer Price: <strong style="color:var(--wine);font-size:13px">${money(finalPrice)}</strong>
              </div>
            </div>
            <div class="showcase-slot-controls" style="gap:8px">
              <label style="font-size:11px;color:var(--muted);display:flex;align-items:center;gap:4px">
                Offer %:
                <input type="number" min="1" max="90" value="${offerDisc}" data-offer-disc-idx="${idx}" style="width:60px;padding:4px 6px;border:1px solid #d9cec0;border-radius:4px;font-size:12px">
              </label>
              <button type="button" class="mini-btn danger" data-remove-offer-idx="${idx}">Remove</button>
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('[data-offer-disc-idx]').forEach(input => {
        input.onchange = () => {
          const idx = Number(input.dataset.offerDiscIdx);
          const val = Math.min(90, Math.max(1, Number(input.value || 30)));
          if (activeSiteConfig.offers.items[idx]) {
            activeSiteConfig.offers.items[idx].offerDiscount = val;
            renderOffersItemsList();
          }
        };
      });

      listEl.querySelectorAll('[data-remove-offer-idx]').forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.removeOfferIdx);
          activeSiteConfig.offers.items.splice(idx, 1);
          renderOffersItemsList();
        };
      });
    }

    function attachConsoleUploadListeners() {
      const bindUpload = (inputEl, hiddenValEl, previewEl, msgPrefix, folder = 'site-console') => {
        if (!inputEl) return;
        inputEl.onchange = async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          status($('#siteConsoleStatus'), `Uploading ${msgPrefix} to Supabase Storage...`);
          try {
            const url = await uploadMediaToBucket(file, folder);
            if (hiddenValEl) hiddenValEl.value = url;
            if (previewEl) previewEl.src = url;
            status($('#siteConsoleStatus'), `${msgPrefix} uploaded! Click "Save All Site Console Edits" to publish live.`);
          } catch (err) {
            status($('#siteConsoleStatus'), `Upload failed: ${err.message}`);
          }
        };
      };

      bindUpload($('#heroPosterUpload'), $('#heroPosterVal'), $('#heroPosterPreview'), 'Hero poster');
      bindUpload($('#heroVideoUpload'), $('#heroVideoSrcVal'), null, 'Hero video');
      bindUpload($('#festImageUpload'), $('#festImageVal'), $('#festImagePreview'), 'Festival banner');
      bindUpload($('#offersImageUpload'), $('#offersImageVal'), $('#offersImagePreview'), 'Offer card image');
      bindUpload($('#craftPosterUpload'), $('#craftPosterVal'), $('#craftPosterPreview'), 'Craft poster');
      bindUpload($('#craftVideoUpload'), $('#craftVideoSrcVal'), null, 'Craft video');

      document.querySelectorAll('.cat-file-input').forEach(input => {
        const idx = input.dataset.index;
        bindUpload(input, $(`#catImageVal_${idx}`), $(`#catThumb_${idx}`), `Category #${Number(idx) + 1} image`);
      });
    }

    $('#siteConsoleForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!client) return;

      const btn = $('#saveSiteConsoleBtn');
      btn.disabled = true;
      status($('#siteConsoleStatus'), 'Publishing Site Console updates to Supabase...');

      const config = {
        hero: {
          poster: $('#heroPosterVal').value.trim(),
          videoSrc: $('#heroVideoSrcVal').value.trim()
        },
        festival: {
          image: $('#festImageVal').value.trim(),
          badge: $('#festBadgeVal').value.trim(),
          title: $('#festTitleVal').value.trim(),
          description: $('#festDescVal').value.trim(),
          buttonText: $('#festBtnTextVal').value.trim(),
          buttonLink: $('#festBtnLinkVal').value.trim()
        },
        offers: {
          enabled: $('#offersToggleVal').checked,
          name: $('#offersNameVal').value.trim() || 'Special Offers',
          subtitle: $('#offersSubtitleVal').value.trim() || 'Curated discounts on pure handlooms',
          image: $('#offersImageVal').value.trim() || 'assets/kpp-banarasi-edit.jpg',
          link: 'collection.html?offers=true',
          defaultDiscount: Number($('#offersDefaultDiscountVal').value || 30),
          items: Array.isArray(activeSiteConfig.offers?.items) ? activeSiteConfig.offers.items : []
        },
        handloomSection: {
          kicker: $('#handloomKickerVal').value.trim(),
          title: $('#handloomTitleVal').value.trim()
        },
        categories: activeSiteConfig.categories.map((cat, idx) => ({
          name: cat.name,
          subtitle: $(`#catSubVal_${idx}`).value.trim(),
          image: $(`#catImageVal_${idx}`).value.trim(),
          link: cat.link
        })),
        craft: {
          title: $('#craftTitleVal').value.trim(),
          description: $('#craftDescVal').value.trim(),
          videoSrc: $('#craftVideoSrcVal').value.trim(),
          poster: $('#craftPosterVal').value.trim()
        }
      };

      try {
        const { error } = await client
          .from('kpp_site_config')
          .upsert({
            id: 'main',
            config,
            custom_colors: customColors,
            updated_at: new Date().toISOString(),
            updated_by: currentUser?.id || null
          }, { onConflict: 'id' });

        if (error) throw new Error(error.message);
        activeSiteConfig = config;
        try {
          localStorage.setItem('kpp-site-console-config', JSON.stringify(config));
          localStorage.setItem('kpp-custom-colors', JSON.stringify(customColors));
        } catch (err) {}
        broadcastSync('SITE_CONSOLE_UPDATED');

        $('#siteConsoleStatus').innerHTML = `<span style="color:#2e7d32;font-weight:600">&#10004; Site Console updates saved &amp; synced live to storefront!</span> <a href="${safeHtml(STOREFRONT_BASE)}index.html" target="_blank" rel="noopener" style="color:var(--gold);text-decoration:underline;font-weight:600;margin-left:8px">View Storefront Live &rarr;</a>`;
      } catch (err) {
        status($('#siteConsoleStatus'), `Save failed: ${err.message}`);
      } finally {
        btn.disabled = false;
      }
    };

    $('#resetDefaultsBtn').onclick = async () => {
      if (!confirm('Reset Site Console banners, copy, and category media to defaults?')) return;
      activeSiteConfig = JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG));
      populateSiteConsoleForm();
      if (client && migrationReady) {
        await client.from('kpp_site_config').upsert({
          id: 'main',
          config: activeSiteConfig,
          custom_colors: customColors,
          updated_at: new Date().toISOString(),
          updated_by: currentUser?.id || null
        }, { onConflict: 'id' });
      }
      broadcastSync('SITE_CONSOLE_UPDATED');
      status($('#siteConsoleStatus'), 'Reset to defaults completed and synced.');
    };

    // -------------------------------------------------------------
    // 9. Orders & Invoices Tabs
    // -------------------------------------------------------------
    const ORDER_STATUSES = ['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];

    async function loadAdminOrders() {
      if (!client || !$('#adminOrderRows')) return;
      status($('#ordersStatus'), 'Loading customer orders...');
      const { data, error } = await client
        .from('kpp_orders')
        .select('id,order_number,placed_at,status,total_inr,shipping_address')
        .order('placed_at', { ascending: false })
        .limit(100);

      if (error) {
        status($('#ordersStatus'), `Error loading orders: ${error.message}`);
        return;
      }
      status($('#ordersStatus'), '');
      if (!data?.length) {
        $('#adminOrderRows').innerHTML = '<tr><td colspan="6">No customer orders yet.</td></tr>';
        return;
      }
      $('#adminOrderRows').innerHTML = data.map(o => `
        <tr>
          <td><strong>${safeHtml(o.order_number)}</strong></td>
          <td>${new Date(o.placed_at).toLocaleDateString('en-IN')}</td>
          <td>${safeHtml(o.shipping_address?.full_name || 'Customer')}<br><small>${safeHtml(o.shipping_address?.phone || '')}</small></td>
          <td>${safeHtml(o.shipping_address?.city || '')}, ${safeHtml(o.shipping_address?.state || '')}</td>
          <td>${money(o.total_inr)}</td>
          <td>
            <select class="select-picker" data-order-status="${safeHtml(o.id)}" style="padding:6px 8px;font-size:12px">
              ${ORDER_STATUSES.map(st => `<option value="${st}" ${o.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </td>
        </tr>
      `).join('');

      document.querySelectorAll('[data-order-status]').forEach(sel => {
        sel.onchange = async () => {
          const { error: upErr } = await client.from('kpp_orders').update({ status: sel.value }).eq('id', sel.dataset.orderStatus);
          if (upErr) alert(upErr.message);
          else status($('#ordersStatus'), `Order status updated to "${sel.value}".`);
        };
      });
    }

    async function loadInvoices() {
      if (!client || !$('#invoiceRows')) return;
      status($('#invoiceStatus'), 'Loading archived invoices...');
      const { data, error } = await client
        .from('kpp_invoices')
        .select('bill_no,invoice_date,customer_name,total_inr,retention_until,source_invoice_url')
        .order('invoice_date', { ascending: false })
        .limit(200);

      if (error) {
        status($('#invoiceStatus'), `Error loading invoices: ${error.message}`);
        return;
      }
      status($('#invoiceStatus'), '');
      archivedInvoices = Array.isArray(data) ? data : [];
      renderInvoiceRows(archivedInvoices);
    }

    function renderInvoiceRows(rows) {
      const tbody = $('#invoiceRows');
      if (!tbody) return;
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="6">No archived bills yet.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map(inv => `
        <tr>
          <td><strong>${safeHtml(inv.bill_no)}</strong></td>
          <td>${safeHtml(inv.invoice_date)}</td>
          <td>${safeHtml(inv.customer_name)}</td>
          <td>${money(inv.total_inr)}</td>
          <td>${safeHtml(inv.retention_until)}</td>
          <td>${inv.source_invoice_url ? `<a href="${safeHtml(inv.source_invoice_url)}" target="_blank" rel="noopener">View</a>` : '&mdash;'}</td>
        </tr>
      `).join('');
    }

    $('#invoiceSearch')?.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      const filtered = q
        ? archivedInvoices.filter(i => `${i.bill_no} ${i.customer_name} ${i.invoice_date}`.toLowerCase().includes(q))
        : archivedInvoices;
      renderInvoiceRows(filtered);
    });

    // -------------------------------------------------------------
    // 10. Tab Switching
    // -------------------------------------------------------------
    const panels = ['productPanel', 'siteConsolePanel', 'ordersPanel', 'invoicePanel'];
    function switchAdminTab(tabId) {
      if (!panels.includes(tabId)) return;
      document.querySelectorAll('[data-tab]').forEach(x => {
        x.classList.toggle('active', x.dataset.tab === tabId);
      });
      panels.forEach(id => {
        const el = $('#' + id);
        if (el) el.classList.toggle('hide', id !== tabId);
      });
      if (tabId === 'siteConsolePanel') {
        renderSiteConsoleShowcaseLists();
        populateSiteConsoleForm();
      }
      if (tabId === 'ordersPanel') loadAdminOrders();
      if (tabId === 'invoicePanel') loadInvoices();
    }

    document.querySelectorAll('[data-tab]').forEach(b => {
      b.onclick = () => switchAdminTab(b.dataset.tab);
    });
  