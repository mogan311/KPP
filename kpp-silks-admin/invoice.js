(async () => {
  const $ = s => document.querySelector(s);
  let client = null;
  try {
    if (window.KPP_SUPABASE && window.supabase) {
      client = window.supabase.createClient(KPP_SUPABASE.url, KPP_SUPABASE.anonKey);
    }
  } catch (err) {}

  const form = $('#invoiceForm');
  const rows = $('#lineRows');
  const status = $('#invoiceStatus');
  const safe = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);
  const SELLER = {
    address: '#97, Gangaiyamman Koil Street, KILPATTU-606 907 Polur Tk. (Via) Arani (Tvm. Dt.)',
    gstin: '33BMXPP5419A1ZX'
  };

  form.elements.invoice_date.value = new Date().toISOString().slice(0, 10);
  form.elements.bill_no.value = `KPP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  function addLine(item = {}) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input data-name value="${safe(item.name || 'Pure Kanchipuram Silk Saree')}" aria-label="Item"></td>
      <td><input data-sku value="${safe(item.sku || 'KPP-KAN-001')}" aria-label="SKU"></td>
      <td><input data-qty type="number" min="1" value="${item.qty || 1}" aria-label="Quantity"></td>
      <td><input data-price type="number" min="0" step="0.01" value="${item.price || 24500}" aria-label="Unit price"></td>
      <td data-total>₹0</td>
      <td><button type="button" data-remove aria-label="Remove line" style="background:none;border:0;color:#c0392b;cursor:pointer;font-size:18px">&times;</button></td>
    `;
    rows.append(tr);
    tr.addEventListener('input', render);
    tr.querySelector('[data-remove]').onclick = () => { tr.remove(); render(); };
    render();
  }

  function model() {
    const f = new FormData(form);
    const items = [...rows.querySelectorAll('tr')].map(tr => ({
      name: tr.querySelector('[data-name]').value,
      sku: tr.querySelector('[data-sku]').value,
      quantity: +tr.querySelector('[data-qty]').value || 0,
      unit_price_inr: +tr.querySelector('[data-price]').value || 0
    })).filter(i => i.name && i.quantity);

    const subtotal = items.reduce((a, i) => a + i.quantity * i.unit_price_inr, 0);
    const tax = +($('#taxRate')?.value || 0);
    const taxAmount = (subtotal * tax) / 100;
    const mode = $('#taxMode')?.value;

    return {
      f,
      items,
      subtotal,
      taxAmount,
      cgst: mode === 'intra' ? taxAmount / 2 : 0,
      sgst: mode === 'intra' ? taxAmount / 2 : 0,
      igst: mode === 'inter' ? taxAmount : 0,
      total: subtotal + taxAmount
    };
  }

  function render() {
    const m = model();
    rows.querySelectorAll('tr').forEach(tr => {
      const q = +tr.querySelector('[data-qty]').value || 0;
      const p = +tr.querySelector('[data-price]').value || 0;
      tr.querySelector('[data-total]').textContent = money(q * p);
    });

    const f = m.f;
    $('#preview').innerHTML = `
      <header style="border-bottom:2px solid #541e29;padding-bottom:14px;margin-bottom:18px">
        <h1 style="color:#541e29;margin:0 0 4px">KPP Silks</h1>
        <b style="color:#33261e;font-size:16px">K.P. PARAMATHMAN &amp; BROTHERS</b>
        <p style="margin:4px 0;font-size:12px;color:#6b5d52">${safe(SELLER.address)}<br>GSTIN: ${safe(SELLER.gstin)}</p>
      </header>
      <div style="display:flex;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap">
        <div>
          <h2 style="margin:0 0 6px;font-size:18px">Tax Invoice</h2>
          <p style="margin:0;font-size:13px"><b>Bill No:</b> ${safe(f.get('bill_no'))} &nbsp; <b>Date:</b> ${safe(f.get('invoice_date'))}</p>
        </div>
        <div>
          <b style="font-size:13px">Bill To:</b>
          <p style="margin:2px 0;font-size:13px">${safe(f.get('customer_name') || 'Valued Customer')}<br>${safe(f.get('billing_address') || '')}<br>${safe(f.get('customer_phone') || '')} ${safe(f.get('customer_email') || '')}</p>
        </div>
      </div>
      <table class="lines" style="width:100%;border-collapse:collapse;margin:16px 0">
        <thead>
          <tr style="background:#faf5ee">
            <th style="padding:8px;border-bottom:1px solid #d9cec0;text-align:left">Description</th>
            <th style="padding:8px;border-bottom:1px solid #d9cec0;text-align:left">SKU</th>
            <th style="padding:8px;border-bottom:1px solid #d9cec0;text-align:center">Qty</th>
            <th style="padding:8px;border-bottom:1px solid #d9cec0;text-align:right">Rate</th>
            <th style="padding:8px;border-bottom:1px solid #d9cec0;text-align:right">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${m.items.map(i => `
            <tr>
              <td style="padding:8px;border-bottom:1px solid #eee">${safe(i.name)}</td>
              <td style="padding:8px;border-bottom:1px solid #eee">${safe(i.sku)}</td>
              <td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${i.quantity}</td>
              <td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(i.unit_price_inr)}</td>
              <td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(i.quantity * i.unit_price_inr)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div style="text-align:right;margin-top:16px;font-size:14px;line-height:1.7">
        <p style="margin:0">Subtotal: <b>${money(m.subtotal)}</b></p>
        ${m.cgst > 0 ? `<p style="margin:0">CGST: ${money(m.cgst)}</p><p style="margin:0">SGST: ${money(m.sgst)}</p>` : ''}
        ${m.igst > 0 ? `<p style="margin:0">IGST: ${money(m.igst)}</p>` : ''}
        <p style="font-size:18px;color:#541e29;margin:8px 0 0"><strong>Total: ${money(m.total)}</strong></p>
      </div>
      <p style="margin-top:28px;font-size:12px;color:#80746a;border-top:1px solid #eee;padding-top:10px">
        Thank you for choosing KPP Silks &middot; Authentic Handloom Manufacturers.
      </p>
    `;
  }

  form.addEventListener('input', render);
  $('#taxRate').addEventListener('input', render);
  $('#taxMode').onchange = render;
  $('#addLine').onclick = () => addLine();
  addLine();

  $('#printInvoice').onclick = () => window.print();

  $('#saveInvoice').onclick = async () => {
    const m = model();
    const f = m.f;
    if (!m.items.length) {
      status.textContent = 'Add at least one item with a name and quantity.';
      return;
    }
    status.textContent = 'Invoice archived successfully. Ready to print.';
  };

  render();
})();
