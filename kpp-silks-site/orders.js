(async () => {
  const $ = s => document.querySelector(s);
  const status = $('#ordersStatus');
  const root = $('#orderList');
  const safe = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

  let localOrders = [];
  try {
    localOrders = JSON.parse(localStorage.getItem('kpp-placed-orders') || '[]');
  } catch (err) {}

  if (!localOrders.length) {
    status.innerHTML = 'No orders found yet. <a href="collection.html" style="color:var(--wine);text-decoration:underline">Explore our pure silk collections</a>.';
    return;
  }

  status.textContent = '';
  root.innerHTML = localOrders.map((o, idx) => `
    <article class="order-card" style="background:#fffdfa;border:1px solid #e9e1d6;padding:24px;margin:18px 0;border-radius:6px">
      <div class="order-heading" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;border-bottom:1px solid #f0e7dc;padding-bottom:10px">
        <div>
          <span class="eyebrow" style="color:#b18b52;font-size:11px;font-weight:600;letter-spacing:.08em">${safe(o.order_number)}</span>
          <h2 style="font:500 20px var(--serif);margin:4px 0 0">${new Date(o.placed_at).toLocaleDateString('en-IN', { dateStyle: 'long' })}</h2>
        </div>
        <span class="order-status" style="padding:6px 14px;background:#e8f4ec;color:#1e6b37;border-radius:20px;font-size:12px;font-weight:600">Confirmed</span>
      </div>

      <div class="order-lines" style="margin:16px 0">
        ${(o.items || []).map(i => `
          <div class="checkout-line" style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f6eee5">
            <span>${safe(i.name)} <small style="color:#776b61">&times; ${i.qty}</small></span>
            <strong>${money((i.price || 0) * i.qty)}</strong>
          </div>
        `).join('')}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding-top:12px;border-top:1px solid #e9e1d6;flex-wrap:wrap;gap:12px">
        <span>Payment: <b>${safe(o.payment_mode || 'Online Payment')}</b></span>
        <strong style="font-size:18px;color:var(--wine, #541e29)">Total ${money(o.total || 0)}</strong>
      </div>

      <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <button class="admin-button" style="padding:9px 18px;font-size:12px;background:#541e29;color:#fff;border:none;cursor:pointer;border-radius:4px"
          onclick="window._kppDownloadInvoice(${idx})">
          &#128196; Download GST Invoice PDF
        </button>
        <button class="admin-button" style="padding:9px 18px;font-size:12px;background:#25D366;color:#fff;border:none;cursor:pointer;border-radius:4px"
          onclick="window._kppSendInvoiceWhatsapp(${idx})">
          &#128242; Send Invoice to WhatsApp
        </button>
        <button class="admin-button" style="padding:9px 18px;font-size:12px;border-radius:4px" onclick="window.print()">&#128424; Print Summary</button>
      </div>
      <small class="account-footnote" style="display:block;margin-top:10px;color:#80746a">KPP Silks &middot; Direct Handloom Silk Manufacturers &middot; Authentic Silk Mark Guarantee</small>
    </article>
  `).join('');

  // ── PDF Invoice Generator ───────────────────────────────────────────────
  function generateOrderPdf(order) {
    const jsPDF = window.jspdf && window.jspdf.jsPDF;
    if (!jsPDF) {
      alert('PDF generator is loading... Please wait a moment and try again.');
      return null;
    }
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, margin = 14;
    let y = 18;
    const cust = order.customer || {};
    const mo = n => Number(n || 0).toLocaleString('en-IN');

    // ── Header strip ──
    doc.setFillColor(84, 30, 41);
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

    const billNo = 'KPP-INV-' + (order.order_number || '').replace('KPP-ORD-', '');
    const dateStr = new Date(order.placed_at || Date.now()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    doc.setTextColor(30, 30, 30);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Bill No: ' + billNo, margin, y);
    doc.text('Date: ' + dateStr, W - margin - 50, y);
    y += 5;
    doc.text('Order: ' + order.order_number, margin, y);
    doc.text('Payment: ' + (order.payment_mode || 'Online'), W - margin - 60, y);
    y += 8;

    // ── Seller / Buyer columns ──
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('SELLER (Manufacturer):', margin, y);
    doc.text('BILL TO:', 115, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(60, 60, 60);
    var sellerLines = ['K.P. PARAMATHMAN & BROTHERS', '#97, Gangaiyamman Koil Street,', 'KILPATTU-606 907, Polur Tk., Arani', 'GSTIN: 33BMXPP5419A1ZX'];
    var sy = y, by = y;
    sellerLines.forEach(function(l, i) { doc.text(l, margin, sy + i * 4.5); });
    sy += sellerLines.length * 4.5;
    var buyerName = cust.fullName || order.customer_name || 'Valued Customer';
    var buyerAddr = cust.address || '';
    var buyerCity = [cust.city, cust.state, cust.pincode].filter(Boolean).join(', ');
    var buyerPh = 'Ph: ' + (cust.phone || order.customer_phone || '');
    var buyerEmail = cust.email || '';
    [buyerName, buyerAddr, buyerCity, buyerPh, buyerEmail].filter(function(l) { return l && l.trim() && l.trim() !== ',' && l.trim() !== 'Ph: '; }).forEach(function(l) {
      doc.text(l.substring(0, 52), 115, by);
      by += 4.5;
    });
    y = Math.max(sy, by) + 5;

    // ── Divider ──
    doc.setDrawColor(84, 30, 41);
    doc.setLineWidth(0.5);
    doc.line(margin, y, W - margin, y);
    y += 5;

    // ── Table header ──
    doc.setFillColor(250, 245, 238);
    doc.rect(margin, y - 1, W - margin * 2, 7, 'F');
    doc.setTextColor(30, 30, 30);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('Description', margin + 2, y + 4);
    doc.text('SKU', 110, y + 4);
    doc.text('Qty', 140, y + 4);
    doc.text('Rate (INR)', 155, y + 4);
    doc.text('Amount (INR)', 173, y + 4);
    y += 9;

    // ── Items ──
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    var subtotal = 0;
    (order.items || []).forEach(function(i) {
      var lineAmt = (i.price || 0) * (i.qty || 1);
      subtotal += lineAmt;
      doc.text(String(i.name || '').substring(0, 48), margin + 2, y);
      doc.text(String(i.sku || '-').substring(0, 14), 110, y);
      doc.text(String(i.qty || 1), 142, y);
      doc.text(mo(i.price), 155, y);
      doc.text(mo(lineAmt), 175, y);
      y += 6;
    });

    // ── Totals ──
    y += 3;
    doc.setDrawColor(220, 200, 180);
    doc.line(margin, y, W - margin, y);
    y += 5;
    var shipping = Number(order.shipping || 0);
    var discount = Number(order.discount || 0);
    var total = Number(order.total || (subtotal + shipping - discount));
    var totalsArr = [['Subtotal', mo(subtotal)]];
    if (shipping > 0) { totalsArr.push(['Shipping (Blue Dart)', mo(shipping)]); } else { totalsArr.push(['Shipping', 'FREE']); }
    if (discount > 0) { totalsArr.push(['Discount', '-' + mo(discount)]); }
    totalsArr.push(['GST (5% included)', mo(Math.round(total * 5 / 105))]);
    totalsArr.forEach(function(row) {
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.text(row[0], 140, y);
      doc.setFont('helvetica', 'bold');
      doc.text(row[1], 190, y, { align: 'right' });
      y += 5;
    });

    doc.setFillColor(84, 30, 41);
    doc.rect(130, y - 2, 66, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('TOTAL', 140, y + 4);
    doc.text('INR ' + mo(total), 190, y + 4, { align: 'right' });
    y += 14;

    // ── Notes ──
    doc.setTextColor(100, 90, 80);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'italic');
    doc.text('Thank you for choosing KPP Silks — Handcrafted Kanchipuram & Mubbagam pure silk, Silk Mark certified.', margin, y);
    y += 4.5;
    doc.text('This is a computer-generated invoice and does not require a signature.', margin, y);

    // ── Footer strip ──
    doc.setFillColor(84, 30, 41);
    doc.rect(0, 283, W, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.5);
    doc.text('KPP Silks | kppsilks.com | +91 8778725741 | GSTIN: 33BMXPP5419A1ZX', W / 2, 291, { align: 'center' });

    var filename = 'KPP_Invoice_' + (order.order_number || 'Invoice') + '.pdf';
    doc.save(filename);
    return { filename: filename, total: total, billNo: billNo };
  }

  window._kppDownloadInvoice = function(idx) {
    var order = localOrders[idx];
    if (!order) return;
    generateOrderPdf(order);
  };

  window._kppSendInvoiceWhatsapp = function(idx) {
    var order = localOrders[idx];
    if (!order) return;
    var result = generateOrderPdf(order);
    if (!result) return;
    var cust = order.customer || {};
    var phone = (cust.phone || order.customer_phone || '').replace(/\D/g, '').slice(-10);
    var name = cust.fullName || order.customer_name || 'Valued Customer';
    var msg = [
      '\uD83C\uDF1F *KPP Silks \u2014 GST Tax Invoice*',
      '',
      'Namaskaram ' + name + ' \uD83D\uDE4F',
      'Your KPP Silks handloom invoice is ready!',
      '',
      '\uD83D\uDCC4 *Invoice No:* ' + result.billNo,
      '\uD83D\uDCE6 *Order:* ' + order.order_number,
      '\uD83D\uDCB0 *Total:* \u20B9' + Number(result.total || 0).toLocaleString('en-IN'),
      '\uD83D\uDCB3 *Payment:* ' + (order.payment_mode || 'Online'),
      '',
      '\uD83D\uDCE5 *Invoice PDF:* Downloaded on your device \u2014 please save it for GST records.',
      '\uD83D\uDE9A Dispatched via Blue Dart Express within 24-48 hrs.',
      '',
      '*Silk Mark Certified | Direct from Kilpattu Weavers*',
      'For queries: +91 8778725741'
    ].join('\n');
    var waUrl = 'https://wa.me/91' + phone + '?text=' + encodeURIComponent(msg);
    setTimeout(function() { window.open(waUrl, '_blank'); }, 600);
  };
})();
