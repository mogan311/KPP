(function () {
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) {}
  };
  const products = () => (window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []));

  const safeHtml = str => String(str ?? '').replace(/[&<>"']/g, s => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[s]));

  const notify = (message) => {
    const el = document.getElementById('toast');
    if (el) {
      el.textContent = message;
      el.classList.add('show');
      clearTimeout(window.kppToastTimer);
      window.kppToastTimer = setTimeout(() => el.classList.remove('show'), 3000);
    } else {
      alert(message);
    }
  };

  let authUser = null;
  let authReady = Promise.resolve();

  const userKey = (kind) => authUser ? `kpp-${kind}-v1:${authUser.id}` : `kpp-${kind}-v1:guest`;
  const cart = () => read(userKey('cart'), []);
  const wishlist = () => read(userKey('wishlist'), []);

  // Category sanitizer: Enforces the 4 canonical categories (Kanchipuram, Bridal, Cotton, Soft silks)
  // and permanently strips legacy Paithani and Linen Saree
  const sanitizeConfigCategories = (cfg) => {
    if (!cfg || typeof cfg !== 'object') return cfg;
    if (Array.isArray(cfg.categories)) {
      const clean = cfg.categories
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

      const canon = [
        { name: 'Kanchipuram silk saree', subtitle: 'Heirloom Korvai Masterpiece', image: 'assets/story-kanchipuram.png', link: 'collection.html?category=Kanchipuram+silk+saree' },
        { name: 'Bridal silks', subtitle: 'Made for eternal vows', image: 'assets/kpp-festival-editorial.png', link: 'collection.html?category=Bridal+silks' },
        { name: 'Cotton sarees', subtitle: 'Everyday elegance, every thread', image: 'assets/kpp-banarasi-edit.jpg', link: 'collection.html?category=Cotton+sarees' },
        { name: 'Soft silks', subtitle: 'Light as a lovely thought', image: 'assets/kpp-modern-sarees.jpg', link: 'collection.html?category=Soft+silks' }
      ];

      cfg.categories = canon.map(def => {
        const found = clean.find(c => c.name.toLowerCase() === def.name.toLowerCase());
        return found ? { ...def, ...found, name: def.name } : def;
      });
    }
    return cfg;
  };

  // Load cached site config and custom colors for zero-flicker paint
  try {
    const cachedCfg = read('kpp-site-console-config', null);
    if (cachedCfg && typeof cachedCfg === 'object') {
      window.KPP_SITE_CONFIG = sanitizeConfigCategories(cachedCfg);
      write('kpp-site-console-config', window.KPP_SITE_CONFIG);
    }
    const cachedCols = read('kpp-custom-colors', []);
    if (Array.isArray(cachedCols)) window.KPP_CUSTOM_COLORS = cachedCols;
  } catch (err) {}

  const update = () => {
    const prods = products();
    let currentCart = cart();
    let currentWish = wishlist();

    // Sanitize guest / user cart & wishlist against active catalog so deleted or test orphan IDs don't linger
    if (prods.length > 0) {
      const validCart = currentCart.filter(item => prods.some(p => p.id === (item?.id || item)));
      if (validCart.length !== currentCart.length) {
        write(userKey('cart'), validCart);
        currentCart = validCart;
      }
      const validWish = currentWish.filter(id => prods.some(p => p.id === id));
      if (validWish.length !== currentWish.length) {
        write(userKey('wishlist'), validWish);
        currentWish = validWish;
      }
    }

    const totalCount = currentCart.reduce((n, item) => n + Number(item.qty || 0), 0);
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = totalCount;
      el.style.display = totalCount > 0 ? '' : 'none';
    });

    const wishCount = currentWish.length;
    document.querySelectorAll('[data-wishlist-count]').forEach(el => {
      el.textContent = wishCount;
      el.style.display = wishCount > 0 ? '' : 'none';
    });

    document.querySelectorAll('[data-wish-toggle]').forEach(el => {
      const isSaved = wishlist().includes(el.dataset.wishToggle);
      el.classList.toggle('is-saved', isSaved);
      el.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
    });

    document.querySelectorAll('[data-account-link]').forEach(el => {
      const activeCust = window.KPPCustomer ? window.KPPCustomer.getActive() : read('kpp-active-customer', null);
      const label = el.querySelector('.account-label');
      if (activeCust && activeCust.fullName) {
        const firstName = activeCust.fullName.trim().split(' ')[0];
        if (label) label.textContent = `Welcome, ${firstName}`;
        else el.textContent = `Welcome, ${firstName}`;
        el.classList.add('is-logged-in');
        el.setAttribute('aria-label', `Account of ${activeCust.fullName}`);
        el.setAttribute('title', `Signed in as ${activeCust.fullName}`);
      } else {
        if (label) label.textContent = authUser ? 'My account' : 'Sign in';
        else el.textContent = authUser ? 'My account' : 'Sign in';
        el.classList.remove('is-logged-in');
        el.setAttribute('aria-label', authUser ? 'My account' : 'Sign in');
        el.setAttribute('title', 'Sign in');
      }
    });
  };

  async function getSignedInUser() {
    if (!window.kppClient?.auth) return null;
    try {
      const { data, error } = await window.kppClient.auth.getSession();
      if (error) return null;
      authUser = data.session?.user || null;
      if (authUser) {
        const { data: state } = await window.kppClient
          .from('kpp_customer_state')
          .select('cart,wishlist')
          .eq('user_id', authUser.id)
          .maybeSingle();
        if (state) {
          write(userKey('cart'), state.cart || []);
          write(userKey('wishlist'), state.wishlist || []);
        }
      }
    } catch (err) {
      authUser = null;
    }
    update();
    return authUser;
  }

  async function saveState() {
    if (!authUser || !window.kppClient) return;
    try {
      const row = { user_id: authUser.id, cart: cart(), wishlist: wishlist(), updated_at: new Date().toISOString() };
      await window.kppClient.from('kpp_customer_state').upsert(row, { onConflict: 'user_id' });
    } catch (err) {}
  }

  async function add(id, qty = 1) {
    const p = products().find(item => item.id === id);
    if (!p) return;
    const items = cart();
    const row = items.find(item => item.id === id);
    if (row) row.qty += qty;
    else items.push({ id, qty });
    write(userKey('cart'), items);
    update();
    await saveState();
    notify(`${p.name} added to your bag`);
  }

  async function removeCartItem(id) {
    const items = cart().filter(item => item.id !== id);
    write(userKey('cart'), items);
    update();
    await saveState();
  }

  async function toggleWish(id) {
    let items = wishlist();
    const willAdd = !items.includes(id);
    items = willAdd ? [...items, id] : items.filter(item => item !== id);
    write(userKey('wishlist'), items);
    update();
    await saveState();
    notify(willAdd ? 'Saved to your wishlist' : 'Removed from your wishlist');
  }

  async function buyNow(id) {
    const list = products();
    const product = list.find(p => p.id === id) || list[0];
    if (!product) {
      notify('No sarees available to order yet.');
      return;
    }
    if (window.openKPPBuyNow) {
      window.openKPPBuyNow(product.id);
      return;
    }
    location.href = `checkout.html?id=${encodeURIComponent(product.id)}`;
  }

  function openPanel(which) {
    const panel = document.getElementById(which);
    if (!panel) return;
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    renderPanel(which);
  }

  function closePanels() {
    document.querySelectorAll('.store-panel').forEach(panel => {
      panel.classList.remove('is-open');
      panel.setAttribute('aria-hidden', 'true');
    });
  }

  const formatPanelPrice = p => {
    if (window.KPP_PRICE_HTML) return window.KPP_PRICE_HTML(p);
    return window.KPP_FORMAT_PRICE ? window.KPP_FORMAT_PRICE(p.price) : `₹${p.price || 0}`;
  };

  function renderPanel(which) {
    const root = document.querySelector(`[data-panel-content="${which}"]`);
    if (!root) return;

    if (which === 'search') {
      root.innerHTML = `
        <div class="search-wrap">
          <input type="search" placeholder="Search by weave, colour or collection..." aria-label="Search sarees" data-search-input>
          <div class="panel-results" data-search-results></div>
        </div>
      `;
      const input = root.querySelector('[data-search-input]');
      const runSearch = () => {
        const query = input.value.toLowerCase().trim();
        const all = products();
        const found = query
          ? all.filter(p => (p.name + ' ' + (p.collections || []).join(' ') + ' ' + (p.category || '') + ' ' + (p.colour || '') + ' ' + (p.sku || '')).toLowerCase().includes(query))
          : all.slice(0, 8);

        root.querySelector('[data-search-results]').innerHTML = found.map(p => `
          <a class="panel-item" href="product.html?id=${encodeURIComponent(p.id)}">
            <img src="${p.image}" alt="${safeHtml(p.name)}">
            <span>${safeHtml(p.name)}<small>${safeHtml(p.collection || p.category)}</small></span>
            <b>${formatPanelPrice(p)}</b>
          </a>
        `).join('') || `<p style="padding:20px;text-align:center;color:#80746a">${all.length ? 'No sarees match your search.' : 'Catalog sarees are being added by our master weavers.'}</p>`;
      };
      input.addEventListener('input', runSearch);
      input.focus();
      runSearch();
      return;
    }

    const items = which === 'cart' ? cart() : wishlist().map(id => ({ id, qty: 1 }));
    if (!items.length) {
      root.innerHTML = `
        <div class="panel-empty" style="text-align:center;padding:40px 20px;color:#80746a">
          <p>${which === 'cart' ? 'Your bag is empty. Explore our handloom pure silk collection.' : 'No saved sarees yet.'}</p>
          <a class="panel-cta" href="collection.html" style="display:inline-block;margin-top:12px;padding:10px 20px;background:var(--wine);color:#fff;text-decoration:none">Explore sarees</a>
        </div>
      `;
      return;
    }

    const allProducts = products();
    root.innerHTML = items.map(item => {
      const p = allProducts.find(prod => prod.id === item.id);
      if (!p) return '';
      return `
        <article class="panel-item">
          <a href="product.html?id=${encodeURIComponent(p.id)}">
            <img src="${p.image}" alt="${safeHtml(p.name)}">
          </a>
          <span>
            <a href="product.html?id=${encodeURIComponent(p.id)}">${safeHtml(p.name)}</a>
            <small>${safeHtml(p.collection || p.category)}</small>
            ${which === 'cart'
              ? `<small>Qty: ${item.qty} &middot; <button type="button" data-remove-cart="${safeHtml(p.id)}" style="background:none;border:0;color:#c0392b;cursor:pointer;font-size:11px;padding:0;text-decoration:underline">Remove</button></small>`
              : `<button type="button" data-remove-wish="${safeHtml(p.id)}" style="background:none;border:0;color:#c0392b;cursor:pointer;font-size:11px;padding:0">Remove</button>`}
          </span>
          <b>${formatPanelPrice(p)}</b>
        </article>
      `;
    }).join('') + (which === 'cart' ? `
      <div class="panel-total">
        <span>Subtotal</span>
        <strong>${window.KPP_FORMAT_PRICE(cart().reduce((sum, item) => sum + ((allProducts.find(p => p.id === item.id)?.price) || 0) * item.qty, 0))}</strong>
        <small>Direct weaver prices with authentic Silk Mark guarantee.</small>
      </div>
      <button class="panel-cta panel-checkout" type="button" data-checkout>Proceed to quick checkout</button>
    ` : '');

    root.querySelectorAll('[data-remove-wish]').forEach(btn => {
      btn.onclick = async () => {
        await toggleWish(btn.dataset.removeWish);
        renderPanel('wishlist');
      };
    });
    root.querySelectorAll('[data-remove-cart]').forEach(btn => {
      btn.onclick = async () => {
        await removeCartItem(btn.dataset.removeCart);
        renderPanel('cart');
      };
    });
  }

  async function refreshProductsFromSupabase() {
    if (!window.kppClient) return;
    try {
      const { data, error } = await window.kppClient
        .from('kpp_products')
        .select('*')
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const mapped = data
          .map(item => (window.KPP_NORMALIZE_PRODUCT ? window.KPP_NORMALIZE_PRODUCT(item) : item))
          .filter(Boolean);
        window.__KPP_SUPABASE_PRODUCTS_LOADED = true;
        window.KPP_PRODUCTS = mapped;
        write('kpp-cached-products', data);
        document.dispatchEvent(new CustomEvent('kpp:products-updated', { detail: { products: mapped } }));
        update();
      }
    } catch (err) {
      console.warn('KPP Storefront product sync error:', err);
    }
  }

  async function refreshSiteConfigFromSupabase() {
    if (!window.kppClient) return;
    try {
      const { data, error } = await window.kppClient
        .from('kpp_site_config')
        .select('config,custom_colors,updated_at')
        .eq('id', 'main')
        .maybeSingle();

      if (!error && data) {
        if (data.config && typeof data.config === 'object') {
          window.KPP_SITE_CONFIG = sanitizeConfigCategories(data.config);
          write('kpp-site-console-config', window.KPP_SITE_CONFIG);
        }
        if (Array.isArray(data.custom_colors)) {
          window.KPP_CUSTOM_COLORS = data.custom_colors;
          write('kpp-custom-colors', data.custom_colors);
        }
        document.dispatchEvent(new CustomEvent('kpp:site-config-updated', {
          detail: { config: window.KPP_SITE_CONFIG, customColors: window.KPP_CUSTOM_COLORS }
        }));
      }
    } catch (err) {
      console.warn('KPP Storefront site-config sync error:', err);
    }
  }

  window.KPP_STORE = {
    cart,
    wishlist,
    add,
    removeCartItem,
    toggleWish,
    buyNow,
    update,
    notify,
    refreshProducts: refreshProductsFromSupabase,
    refreshSiteConfig: refreshSiteConfigFromSupabase,
    money: window.KPP_FORMAT_PRICE,
    getUser: () => authUser
  };

  document.addEventListener('click', event => {
    const buyButton = event.target.closest('[data-buy-now]');
    if (buyButton) {
      event.preventDefault();
      if (event.__kppBuyHandled) return;
      event.__kppBuyHandled = true;
      buyNow(buyButton.dataset.buyNow);
      return;
    }

    const addButton = event.target.closest('[data-add-cart]');
    if (addButton) {
      event.preventDefault();
      add(addButton.dataset.addCart, Number(addButton.dataset.qty || 1));
      return;
    }

    const wishButton = event.target.closest('[data-wish-toggle]');
    if (wishButton) {
      event.preventDefault();
      toggleWish(wishButton.dataset.wishToggle);
      return;
    }

    const panelButton = event.target.closest('[data-open-panel]');
    if (panelButton) {
      event.preventDefault();
      openPanel(panelButton.dataset.openPanel);
      return;
    }

    if (event.target.closest('[data-close-panel]')) {
      closePanels();
      return;
    }

    if (event.target.classList.contains('panel-backdrop')) {
      closePanels();
      return;
    }

    if (event.target.closest('[data-checkout]')) {
      event.preventDefault();
      closePanels();
      const currentCart = cart();
      const firstId = currentCart.length ? currentCart[0].id : (products()[0]?.id);
      if (firstId && window.openKPPBuyNow) {
        window.openKPPBuyNow(firstId);
      } else if (firstId) {
        location.href = `checkout.html?id=${encodeURIComponent(firstId)}`;
      }
    }
  });

  document.addEventListener('DOMContentLoaded', update);
  window.addEventListener('storage', (e) => {
    update();
    if (e.key === 'kpp-site-console-config' || e.key === 'kpp-custom-colors') {
      window.KPP_SITE_CONFIG = read('kpp-site-console-config', window.KPP_SITE_CONFIG || {});
      window.KPP_CUSTOM_COLORS = read('kpp-custom-colors', window.KPP_CUSTOM_COLORS || []);
      document.dispatchEvent(new CustomEvent('kpp:site-config-updated'));
    }
    if (e.key === 'kpp-cached-products') {
      refreshProductsFromSupabase();
    }
  });

  if (window.KPP_SUPABASE && window.supabase) {
    try {
      window.kppClient = window.kppClient || window.supabase.createClient(window.KPP_SUPABASE.url, window.KPP_SUPABASE.anonKey);
      authReady = getSignedInUser();
      refreshProductsFromSupabase();
      refreshSiteConfigFromSupabase();

      // Real-time live sync across browser tabs and ports (Admin :5501 -> Storefront :5500)
      try {
        window.kppClient
          .channel('kpp-public-live-sync')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'kpp_products' }, () => {
            refreshProductsFromSupabase();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'kpp_site_config' }, () => {
            refreshSiteConfigFromSupabase();
          })
          .subscribe();
      } catch (rtErr) {}
    } catch (err) {
      console.warn('Supabase storefront connection warning:', err);
    }
  }
})();
