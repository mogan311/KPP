(() => {
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const buyId = params.get('id');

  let activeDiscountAmount = 0;
  let appliedDiscountCode = '';
  const SHIPPING_FLAT = 92;

  const money = val => new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(Number(val || 0));

  function safeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // Pre-fill customer info if logged in
  function prefillCustomer() {
    try {
      const active = (window.KPPCustomer && window.KPPCustomer.getActive()) ||
        JSON.parse(localStorage.getItem('kpp-active-customer') || 'null');
      if (active) {
        if ($('#contactEmail') && active.email) $('#contactEmail').value = active.email;
        if ($('#contactPhone') && active.phone) $('#contactPhone').value = active.phone.replace('+91', '').trim();
        if ($('#delivPhone') && active.phone) $('#delivPhone').value = active.phone.replace('+91', '').trim();

        if (active.fullName) {
          const parts = active.fullName.trim().split(' ');
          if (parts.length > 1) {
            if ($('#delivFirstName')) $('#delivFirstName').value = parts[0];
            if ($('#delivLastName')) $('#delivLastName').value = parts.slice(1).join(' ');
          } else {
            if ($('#delivLastName')) $('#delivLastName').value = parts[0];
          }
        }

        if ($('#delivAddress') && active.address) $('#delivAddress').value = active.address;
        if ($('#delivCity') && active.city) $('#delivCity').value = active.city;
        if ($('#delivState') && active.state) $('#delivState').value = active.state;
        if ($('#delivPincode') && active.pincode) $('#delivPincode').value = active.pincode;

        const signBtn = $('#contactSignInBtn');
        if (signBtn) {
          signBtn.textContent = `Signed in as ${active.fullName || active.phone}`;
          signBtn.onclick = () => {
            if (window.KPPCustomer && window.KPPCustomer.openModal) window.KPPCustomer.openModal();
          };
        }
      }
    } catch (err) {}
  }

  // Retrieve checkout items
  function getCheckoutItems() {
    const all = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
    if (buyId) {
      const found = all.find(p => p.id === buyId);
      if (found) return [{ product: found, qty: 1 }];
    }

    const cartList = window.KPP_STORE ? window.KPP_STORE.cart() : [];
    if (cartList.length) {
      const mapped = cartList.map(c => {
        const prod = all.find(p => p.id === (c.id || c));
        return prod ? { product: prod, qty: Number(c.qty || 1) } : null;
      }).filter(Boolean);
      if (mapped.length) return mapped;
    }

    // Default sample item if accessed without cart items
    if (all.length) {
      return [{ product: all[0], qty: 1 }];
    }
    return [];
  }

  function renderSummary() {
    const items = getCheckoutItems();
    const container = $('#checkoutItemsContainer');
    const headerBag = $('#headerBagCount');
    const totalQty = items.reduce((sum, item) => sum + item.qty, 0);

    if (headerBag) headerBag.textContent = totalQty;

    if (!items.length) {
      if (container) {
        container.innerHTML = `
          <div style="padding:24px;text-align:center;color:#666;background:#fff;border-radius:6px;border:1px solid #e5e5e5">
            Your shopping bag is empty.<br>
            <a href="collection.html" style="color:var(--wine);font-weight:700;display:inline-block;margin-top:10px">Explore handloom sarees &rarr;</a>
          </div>
        `;
      }
      $('#submitOrderBtn').disabled = true;
      return;
    }

    $('#submitOrderBtn').disabled = false;

    // Render items list
    if (container) {
      container.innerHTML = items.map(item => {
        const p = item.product;
        const lineTotal = (p.price || 0) * item.qty;
        const weightText = p.weight || '1 KILOGRAMS';
        const subtitleText = [p.collection, p.category, `Weight: ${weightText}`].filter(Boolean).join(' · ');

        return `
          <div class="order-item-row">
            <div class="item-thumb-wrap">
              <img src="${p.image || 'assets/edit-one-model.png'}" alt="${safeHtml(p.name)}" class="item-thumb-img">
              <span class="item-qty-badge">${item.qty}</span>
            </div>
            <div class="item-details">
              <div class="item-title">${safeHtml(p.name)}</div>
              <div class="item-meta">${safeHtml(subtitleText)}</div>
            </div>
            <div class="item-price">${money(lineTotal)}</div>
          </div>
        `;
      }).join('');
    }

    // Calculations
    const subtotal = items.reduce((sum, item) => sum + (item.product.price || 0) * item.qty, 0);
    const shipping = subtotal > 20000 ? 0 : SHIPPING_FLAT;
    const finalTotal = Math.max(0, subtotal + shipping - activeDiscountAmount);

    $('#summarySubtotal').textContent = money(subtotal);
    $('#summaryShipping').textContent = shipping === 0 ? 'FREE' : money(shipping);

    if (activeDiscountAmount > 0) {
      $('#discountRow').style.display = 'flex';
      $('#summaryDiscount').textContent = `-${money(activeDiscountAmount)}`;
    } else {
      $('#discountRow').style.display = 'none';
    }

    $('#summaryTotal').textContent = money(finalTotal);
    $('#btnAmountTag').textContent = `INR ${money(finalTotal)}`;
  }

  // Payment radio selection
  document.querySelectorAll('input[name="paymentMethod"]').forEach(radio => {
    radio.addEventListener('change', () => {
      document.querySelectorAll('.payment-option-card').forEach(c => c.classList.remove('is-selected'));
      radio.closest('.payment-option-card')?.classList.add('is-selected');
    });
  });

  // Apply Discount Code
  $('#applyDiscountBtn')?.addEventListener('click', () => {
    const code = $('#discountInput').value.trim().toUpperCase();
    const feedback = $('#discountFeedback');
    const items = getCheckoutItems();
    const subtotal = items.reduce((sum, item) => sum + (item.product.price || 0) * item.qty, 0);

    if (!code) {
      feedback.style.display = 'block';
      feedback.style.color = '#c0392b';
      feedback.textContent = 'Please enter a valid discount code.';
      return;
    }

    if (code === 'KPP10' || code === 'WELCOME10') {
      activeDiscountAmount = Math.round(subtotal * 0.10);
      appliedDiscountCode = code;
      feedback.style.display = 'block';
      feedback.style.color = '#166534';
      feedback.textContent = `Coupon ${code} applied! 10% instant discount (${money(activeDiscountAmount)}).`;
    } else if (code === 'HANDLOOM' || code === 'SPECIAL') {
      activeDiscountAmount = 500;
      appliedDiscountCode = code;
      feedback.style.display = 'block';
      feedback.style.color = '#166534';
      feedback.textContent = `Coupon ${code} applied! ₹500 flat handloom festival discount.`;
    } else {
      feedback.style.display = 'block';
      feedback.style.color = '#c0392b';
      feedback.textContent = 'Invalid promo code. Try "KPP10" for 10% off.';
      activeDiscountAmount = 0;
      appliedDiscountCode = '';
    }
    renderSummary();
  });

  // Location Autocomplete / GPS
  $('#autoFillLocBtn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      alert('Location is not supported in this browser.');
      return;
    }
    const btn = $('#autoFillLocBtn');
    btn.textContent = 'Locating...';
    navigator.geolocation.getCurrentPosition(async pos => {
      try {
        const { latitude, longitude } = pos.coords;
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`);
        const data = await res.json();
        const a = data.address || {};
        if ($('#delivAddress')) $('#delivAddress').value = [a.house_number, a.road, a.suburb].filter(Boolean).join(', ');
        if ($('#delivCity')) $('#delivCity').value = a.city || a.town || a.county || '';
        if ($('#delivPincode')) $('#delivPincode').value = a.postcode || '';
        if (a.state && $('#delivState')) $('#delivState').value = a.state;
        btn.textContent = '✓ Location applied';
      } catch (e) {
        btn.textContent = 'Use GPS location';
        alert('Could not auto-fill address from GPS.');
      }
    }, () => {
      btn.textContent = 'Use GPS location';
      alert('Location access was denied.');
    });
  });

  // PIN code lookup
  $('#delivPincode')?.addEventListener('blur', async () => {
    const pin = $('#delivPincode').value.trim();
    if (!/^\d{6}$/.test(pin)) return;
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
      const data = await res.json();
      const office = data?.[0]?.PostOffice?.[0];
      if (office) {
        if ($('#delivCity') && !$('#delivCity').value) $('#delivCity').value = office.District || office.Block || '';
        if ($('#delivState')) $('#delivState').value = office.State || '';
      }
    } catch (e) {}
  });

  // Sign in link trigger
  $('#contactSignInBtn')?.addEventListener('click', () => {
    if (window.openKPPAuth) {
      window.openKPPAuth('signin', () => {
        prefillCustomer();
        renderSummary();
      });
    } else if (window.KPPCustomer && window.KPPCustomer.openModal) {
      window.KPPCustomer.openModal();
    }
  });

  // Handle Order Submit
  $('#checkoutForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusMsg = $('#checkoutStatusMsg');
    const submitBtn = $('#submitOrderBtn');
    const items = getCheckoutItems();

    if (!items.length) {
      statusMsg.textContent = 'Your bag is empty. Please select a saree.';
      statusMsg.className = 'checkout-status-msg error';
      return;
    }

    const email = $('#contactEmail').value.trim();
    const phone = $('#contactPhone').value.trim();
    const lastName = $('#delivLastName').value.trim();
    const address = $('#delivAddress').value.trim();
    const city = $('#delivCity').value.trim();
    const state = $('#delivState').value;
    const pincode = $('#delivPincode').value.trim();

    if (!email || !phone || !lastName || !address || !city || !state || !pincode) {
      statusMsg.textContent = 'Please fill all required contact and delivery fields.';
      statusMsg.className = 'checkout-status-msg error';
      return;
    }

    if (!/^\d{10}$/.test(phone)) {
      statusMsg.textContent = 'Please enter a valid 10-digit Indian mobile number.';
      statusMsg.className = 'checkout-status-msg error';
      return;
    }

    const firstName = $('#delivFirstName').value.trim();
    const fullName = [firstName, lastName].filter(Boolean).join(' ');
    const fullAddress = [address, $('#delivSuite').value.trim()].filter(Boolean).join(', ');
    const paymentMode = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'razorpay';

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>Processing Order...</span>';
    statusMsg.textContent = 'Securing order and connecting to weaver dispatch...';
    statusMsg.className = 'checkout-status-msg';

    const orderNumber = `KPP-ORD-${Date.now().toString().slice(-6)}`;
    const subtotal = items.reduce((sum, item) => sum + (item.product.price || 0) * item.qty, 0);
    const shipping = subtotal > 20000 ? 0 : SHIPPING_FLAT;
    const finalTotal = Math.max(0, subtotal + shipping - activeDiscountAmount);

    const orderRecord = {
      order_number: orderNumber,
      items: items.map(x => ({
        id: x.product.id,
        name: x.product.name,
        category: x.product.category,
        collection: x.product.collection,
        sku: x.product.sku,
        qty: x.qty,
        price: x.product.price,
        image: x.product.image
      })),
      total: finalTotal,
      subtotal: subtotal,
      shipping: shipping,
      discount: activeDiscountAmount,
      discount_code: appliedDiscountCode,
      customer: {
        fullName: fullName,
        email: email,
        phone: phone.startsWith('+91') ? phone : `+91 ${phone}`,
        address: fullAddress,
        city: city,
        state: state,
        pincode: pincode
      },
      payment_mode: paymentMode === 'razorpay' ? 'Online Payment (Razorpay)' : 'Cash on Delivery (COD)',
      placed_at: new Date().toISOString(),
      tracking: {
        courier: 'Blue Dart Express',
        awb: `KPP-BD-${Math.floor(100000 + Math.random() * 900000)}`,
        status_step: 3,
        status_label: 'Silk Mark Inspection & Purity Sealed',
        current_hub: 'Arani Master Loom Depot',
        estimated_delivery: new Date(Date.now() + 3 * 24 * 3600 * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      }
    };

    // Save active customer profile
    try {
      localStorage.setItem('kpp-active-customer', JSON.stringify(orderRecord.customer));
      const orders = JSON.parse(localStorage.getItem('kpp-placed-orders') || '[]');
      orders.unshift(orderRecord);
      localStorage.setItem('kpp-placed-orders', JSON.stringify(orders));

      // Clear guest cart
      if (!buyId) {
        localStorage.removeItem('kpp-cart-v1:guest');
        localStorage.removeItem('kpp-cart-v1:local');
      }
    } catch (err) {}

    // Save to Supabase orders table if client exists
    if (window.kppClient) {
      try {
        await window.kppClient.from('kpp_orders').insert({
          order_number: orderNumber,
          customer_name: fullName,
          customer_phone: phone,
          customer_email: email,
          address: `${fullAddress}, ${city}, ${state} - ${pincode}`,
          items: orderRecord.items,
          total_inr: finalTotal,
          payment_status: paymentMode === 'cod' ? 'PENDING_COD' : 'PAID_ONLINE',
          order_status: 'CONFIRMED'
        });
      } catch (err) {}
    }

    statusMsg.textContent = `Order ${orderNumber} confirmed! Redirecting to orders...`;
    statusMsg.className = 'checkout-status-msg success';

    setTimeout(() => {
      location.replace(`orders.html?order=${encodeURIComponent(orderNumber)}`);
    }, 1000);
  });

  // Initialize
  prefillCustomer();
  renderSummary();

  document.addEventListener('kpp:products-updated', renderSummary);
  window.addEventListener('storage', (e) => {
    if (e.key === 'kpp-cached-products' || e.key === 'kpp-active-customer') {
      prefillCustomer();
      renderSummary();
    }
  });
})();
