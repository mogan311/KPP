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

    // Prevent duplicate submissions / parallel double clicks
    if (window._kppSubmittingOrder) return;
    window._kppSubmittingOrder = true;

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
      customer_name: fullName,
      customer_phone: phone,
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

    // Save order to Neon PostgreSQL via API
    try {
      await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_number: orderNumber,
          customer_name: fullName,
          customer_phone: phone,
          customer_email: email,
          address: `${fullAddress}, ${city}, ${state} - ${pincode}`,
          shipping_address: orderRecord.customer,
          items: orderRecord.items,
          subtotal_inr: subtotal,
          discount_inr: activeDiscountAmount,
          shipping_inr: shipping,
          total_inr: finalTotal,
          payment_method: paymentMode,
          payment_status: paymentMode === 'cod' ? 'pending' : 'paid',
          order_status: 'confirmed'
        })
      });
    } catch (err) {}

    // ─── Generate PDF Invoice and send via WhatsApp ──────────────────────
    try {
      await generateAndSendInvoice(orderRecord, items, subtotal, shipping, activeDiscountAmount, finalTotal);
    } catch (invErr) {
      console.warn('[KPP Invoice] PDF generation notice:', invErr);
    }

    // ─── Razorpay: open payment if online mode ────────────────────────────
    if (paymentMode === 'razorpay') {
      await launchRazorpayCheckout(orderRecord, finalTotal, function onPaymentDone() {
        statusMsg.textContent = `Payment received! Order ${orderNumber} confirmed. Redirecting to your account...`;
        statusMsg.className = 'checkout-status-msg success';
        setTimeout(() => { location.replace(`account.html?order=${encodeURIComponent(orderNumber)}&tab=orders`); }, 1200);
      }, function onPaymentFailed(err) {
        window._kppSubmittingOrder = false;
        statusMsg.innerHTML = `<span style="color:#b91c1c">⚠ Payment could not be completed: ${err || 'Please retry or choose Cash on Delivery.'}. Your order <strong>${orderNumber}</strong> is saved — contact us on WhatsApp to pay.</span>`;
        statusMsg.className = 'checkout-status-msg';
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>Retry Payment →</span>';
      });
      return; // onPaymentDone handles redirect
    }

    statusMsg.textContent = `Order ${orderNumber} confirmed! Redirecting to your account dashboard...`;
    statusMsg.className = 'checkout-status-msg success';

    setTimeout(() => {
      location.replace(`account.html?order=${encodeURIComponent(orderNumber)}&tab=orders`);
    }, 1000);
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Razorpay Standard Checkout Integration
  // ─────────────────────────────────────────────────────────────────────────
  async function launchRazorpayCheckout(orderRecord, totalAmount, onSuccess, onFail) {
    // Razorpay Key ID — replace with your live key from Razorpay Dashboard
    // Test key: rzp_test_XXXXXXXXXXXXXXXX | Live key: rzp_live_XXXXXXXXXXXXXXXX
    const RAZORPAY_KEY = window.KPP_RAZORPAY_KEY || 'rzp_test_PLACEHOLDER_REPLACE_ME';

    if (!RAZORPAY_KEY || RAZORPAY_KEY.includes('REPLACE') || RAZORPAY_KEY.includes('PLACEHOLDER')) {
      const proceedTest = window.confirm(
        "KPP Silks - Online Payment (Razorpay Test Gateway)\n\n" +
        "Razorpay Key ID is currently in test mode.\n\n" +
        "Click OK to simulate successful payment and confirm this order,\n" +
        "or click Cancel to choose Cash on Delivery."
      );
      if (proceedTest) {
        onSuccess({ razorpay_payment_id: 'pay_test_' + Date.now() });
        return;
      } else {
        onFail('Payment was cancelled.');
        return;
      }
    }

    if (!window.Razorpay) {
      console.warn('[KPP] Razorpay SDK not loaded. Falling back to order confirmation.');
      onSuccess({ payment_method: 'Manual Online' });
      return;
    }

    const customer = orderRecord.customer || {};
    const amountPaise = Math.round(totalAmount * 100); // Razorpay uses paise

    return new Promise((resolve) => {
      const rzp = new window.Razorpay({
        key: RAZORPAY_KEY,
        amount: amountPaise,
        currency: 'INR',
        name: 'KPP Silks',
        description: `Order ${orderRecord.order_number} — Pure Handloom Saree`,
        image: 'https://kppsilks.com/assets/kpp-logo.png',
        order_id: '', // set this if you create a Razorpay server-side order
        prefill: {
          name: customer.fullName || '',
          email: customer.email || '',
          contact: `+91${(customer.phone || '').replace(/\D/g, '').slice(-10)}`
        },
        notes: {
          order_number: orderRecord.order_number,
          address: customer.address || ''
        },
        theme: { color: '#541e29' },
        modal: { ondismiss: function() { onFail('Payment window was closed.'); resolve(); } },
        handler: function(response) {
          console.log('[KPP Razorpay] Payment success:', response);
          onSuccess(response);
          resolve();
        }
      });
      rzp.on('payment.failed', function(response) {
        console.warn('[KPP Razorpay] Payment failed:', response.error);
        onFail(response.error?.description || 'Payment failed.');
        resolve();
      });
      rzp.open();
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PDF Invoice Generation (using jsPDF) + WhatsApp Send
  // ─────────────────────────────────────────────────────────────────────────
  async function generateAndSendInvoice(orderRecord, items, subtotal, shipping, discount, total) {
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) {
      console.warn('[KPP Invoice] jsPDF not loaded, skipping PDF generation.');
      sendWhatsappTextNotification(orderRecord, total);
      return;
    }

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210; // A4 width mm
    const margin = 14;
    let y = 18;

    // ── Header ──
    doc.setFillColor(84, 30, 41); // wine #541e29
    doc.rect(0, 0, W, 32, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('KPP SILKS', margin, 14);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('K.P. PARAMATHMAN & BROTHERS — Direct Weavers, Kilpattu', margin, 20);
    doc.text('GSTIN: 33BMXPP5419A1ZX | Silk Mark Certified Handloom', margin, 25);
    doc.text('TAX INVOICE', W - margin - 32, 20);
    y = 40;

    // ── Bill Info ──
    const billNo = `KPP-${new Date().toISOString().slice(0,10).replaceAll('-','')}-${Math.random().toString(36).slice(2,6).toUpperCase()}`;
    const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    doc.setTextColor(30, 30, 30);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Bill No: ${billNo}`, margin, y);
    doc.text(`Date: ${dateStr}`, W - margin - 50, y);
    y += 5;
    doc.text(`Order: ${orderRecord.order_number}`, margin, y);
    doc.text(`Payment: ${orderRecord.payment_mode}`, W - margin - 60, y);
    y += 8;

    // ── Seller / Buyer ──
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('SELLER (Manufacturer):', margin, y);
    doc.text('BILL TO:', 115, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(60, 60, 60);
    const sellerLines = ['K.P. PARAMATHMAN & BROTHERS', '#97, Gangaiyamman Koil Street,', 'KILPATTU-606 907, Polur Tk., Arani', 'GSTIN: 33BMXPP5419A1ZX'];
    sellerLines.forEach(line => { doc.text(line, margin, y); y += 4.5; });

    let by = y - (sellerLines.length * 4.5); // reset to billing start
    const cust = orderRecord.customer || {};
    const buyerLines = [cust.fullName || 'Valued Customer', cust.address || '', `${cust.city || ''}, ${cust.state || ''} - ${cust.pincode || ''}`, `Ph: ${cust.phone || ''} | ${cust.email || ''}`];
    buyerLines.forEach(line => { if (line.trim() && line.trim() !== ', -') { doc.text(line, 115, by); by += 4.5; } });
    y = Math.max(y, by) + 6;

    // ── Divider ──
    doc.setDrawColor(84, 30, 41);
    doc.setLineWidth(0.5);
    doc.line(margin, y, W - margin, y);
    y += 5;

    // ── Items table header ──
    doc.setFillColor(250, 245, 238);
    doc.rect(margin, y - 1, W - margin * 2, 7, 'F');
    doc.setTextColor(30, 30, 30);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('Description', margin + 2, y + 4);
    doc.text('SKU', 110, y + 4);
    doc.text('Qty', 140, y + 4);
    doc.text('Rate (₹)', 155, y + 4);
    doc.text('Amount (₹)', 175, y + 4);
    y += 9;

    // ── Items rows ──
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    items.forEach(item => {
      const p = item.product;
      const lineAmt = (p.price || 0) * item.qty;
      doc.text(String(p.name || 'Pure Silk Saree').substring(0, 48), margin + 2, y);
      doc.text(String(p.sku || '-').substring(0, 14), 110, y);
      doc.text(String(item.qty), 142, y);
      doc.text(Number(p.price || 0).toLocaleString('en-IN'), 155, y);
      doc.text(lineAmt.toLocaleString('en-IN'), 175, y);
      y += 6;
    });

    // ── Totals ──
    y += 3;
    doc.setDrawColor(220, 200, 180);
    doc.line(margin, y, W - margin, y);
    y += 5;
    doc.setFontSize(8.5);
    const totals = [
      ['Subtotal', subtotal.toLocaleString('en-IN')],
      ...(shipping > 0 ? [['Shipping (Blue Dart)', shipping.toLocaleString('en-IN')]] : [['Shipping', 'FREE']]),
      ...(discount > 0 ? [[`Discount (${orderRecord.discount_code || 'Applied'})`, `-${discount.toLocaleString('en-IN')}`]] : []),
      ['GST (5% included)', Math.round(total * 5 / 105).toLocaleString('en-IN')],
    ];
    totals.forEach(([label, val]) => {
      doc.setFont('helvetica', 'normal');
      doc.text(label, 140, y);
      doc.setFont('helvetica', 'bold');
      doc.text(val, 190, y, { align: 'right' });
      y += 5;
    });
    y += 1;
    doc.setFillColor(84, 30, 41);
    doc.rect(130, y - 2, 66, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('TOTAL', 140, y + 4);
    doc.text(`INR ${total.toLocaleString('en-IN')}`, 190, y + 4, { align: 'right' });
    y += 14;

    // ── Terms & Stamp ──
    doc.setTextColor(100, 90, 80);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'italic');
    doc.text('Thank you for choosing KPP Silks — Handcrafted Kanchipuram & Mubbagam pure silk, Silk Mark certified.', margin, y);
    y += 4.5;
    doc.text('All sarees are quality-checked & dispatched from Kilpattu master weave cluster. For returns, WhatsApp +91 8778725741.', margin, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.text('This is a computer-generated invoice and does not require a signature.', margin, y);

    // ── Footer strip ──
    doc.setFillColor(84, 30, 41);
    doc.rect(0, 283, W, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.5);
    doc.text('KPP Silks | kppsilks.com | +91 8778725741 | GSTIN: 33BMXPP5419A1ZX', W / 2, 291, { align: 'center' });

    // ── Save and trigger download ──
    const pdfBlob = doc.output('blob');
    const pdfUrl = URL.createObjectURL(pdfBlob);
    const pdfFilename = `KPP_Invoice_${orderRecord.order_number}.pdf`;

    // Store PDF URL globally for download link
    window._kppLastInvoicePdfUrl = pdfUrl;
    window._kppLastInvoiceFilename = pdfFilename;

    // Auto-download the PDF
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = pdfFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    console.log('[KPP Invoice] PDF generated and downloaded:', pdfFilename);

    // ── Send WhatsApp notification ──
    sendWhatsappInvoiceNotification(orderRecord, total, pdfFilename);
  }

  function sendWhatsappInvoiceNotification(orderRecord, total, pdfFilename) {
    const phone = (orderRecord.customer?.phone || orderRecord.customer_phone || '').replace(/\D/g,'').slice(-10);
    const name = orderRecord.customer?.fullName || orderRecord.customer_name || 'Valued Customer';
    const orderNo = orderRecord.order_number;
    const payMode = orderRecord.payment_mode || 'Online';

    const msg = [
      `🌟 *KPP Silks — Order Confirmed!*`,
      ``,
      `Namaskaram ${name} 🙏`,
      `Your KPP Silks handloom order is confirmed!`,
      ``,
      `📦 *Order:* ${orderNo}`,
      `💳 *Payment:* ${payMode}`,
      `💰 *Total:* ₹${total.toLocaleString('en-IN')}`,
      ``,
      `📄 *GST Tax Invoice:* Downloading automatically on your device.`,
      `🚚 *Shipping:* Blue Dart Express, dispatched in 24–48 hrs.`,
      ``,
      `*Silk Mark Certified | Direct from Kilpattu Weavers*`,
      `For queries: +91 8778725741`,
    ].join('\n');

    const waUrl = `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`;
    // Open WhatsApp in new tab
    setTimeout(() => { window.open(waUrl, '_blank'); }, 1500);
  }

  function sendWhatsappTextNotification(orderRecord, total) {
    // Fallback when jsPDF not available
    sendWhatsappInvoiceNotification(orderRecord, total, null);
  }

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
