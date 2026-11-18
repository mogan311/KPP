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
  root.innerHTML = localOrders.map(o => `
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
        <span>Payment: <b>Cash on delivery / Verified handover</b></span>
        <strong style="font-size:18px;color:var(--wine, #541e29)">Total ${money(o.total || 0)}</strong>
      </div>

      <div style="margin-top:16px">
        <button class="admin-button" style="padding:9px 18px;font-size:12px" onclick="window.print()">Download / Print Summary</button>
      </div>
      <small class="account-footnote" style="display:block;margin-top:10px;color:#80746a">KPP Silks &middot; Direct Handloom Silk Manufacturers &middot; Authentic Silk Mark Guarantee</small>
    </article>
  `).join('');
})();
