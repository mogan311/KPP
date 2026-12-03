/**
 * KPP Silks - Quick Checkout Phone OTP Modal & Direct Buy Now Engine
 * 
 * Behavior:
 * 1. If returning customer is ALREADY logged in:
 *    - Immediately navigates to checkout.html?id=<productId> (no modal popup).
 * 2. If customer is a GUEST:
 *    - Displays elegant "Quick Checkout" modal (matching user's screenshot Image 8).
 *    - Step 1: Mobile number entry (+91) -> "SEND VERIFICATION OTP →".
 *    - Step 2: 6-digit OTP entry (clean, centered, zero horizontal overflow).
 *    - Upon successful verification:
 *      Immediately redirects to checkout.html?id=<productId>!
 */

(function(window) {
  'use strict';

  let activeProduct = null;
  let activePhone = '';
  let resendCountdownTimer = null;

  // Inject Modal Styles once
  function injectStyles() {
    if (document.getElementById('kppBuyNowStyles')) return;
    const style = document.createElement('style');
    style.id = 'kppBuyNowStyles';
    style.textContent = `
      .kpp-quick-overlay {
        position: fixed;
        inset: 0;
        z-index: 999999;
        display: none;
        align-items: center;
        justify-content: center;
        background: rgba(18, 10, 8, 0.72);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        padding: 16px;
        box-sizing: border-box;
        overflow-x: hidden;
      }
      .kpp-quick-overlay.is-active {
        display: flex !important;
      }
      .kpp-quick-card {
        background: #ffffff;
        border: 1px solid #ebd9cc;
        border-radius: 8px;
        width: 100%;
        max-width: 440px;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
        padding: 24px;
        position: relative;
        box-sizing: border-box;
        animation: kppModalFadeIn 0.2s ease-out;
      }
      @keyframes kppModalFadeIn {
        from { opacity: 0; transform: scale(0.96) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .kpp-quick-close {
        position: absolute;
        top: 14px;
        right: 14px;
        background: none;
        border: none;
        font-size: 20px;
        line-height: 1;
        color: #7b6c5f;
        cursor: pointer;
        padding: 4px 8px;
        transition: color 0.15s;
      }
      .kpp-quick-close:hover {
        color: #541e29;
      }
      .kpp-quick-header {
        display: flex;
        gap: 14px;
        align-items: center;
        padding-bottom: 16px;
        margin-bottom: 18px;
        border-bottom: 1px solid #f2e7dd;
      }
      .kpp-quick-thumb {
        width: 58px;
        height: 72px;
        object-fit: cover;
        border-radius: 4px;
        border: 1px solid #e3d2c2;
        flex-shrink: 0;
        background: #faf6f2;
      }
      .kpp-quick-meta {
        flex: 1;
        min-width: 0;
      }
      .kpp-quick-kicker {
        font-size: 9.5px;
        text-transform: uppercase;
        letter-spacing: 0.12em;
        color: #b78a4d;
        font-weight: 700;
        display: block;
        margin-bottom: 2px;
      }
      .kpp-quick-title {
        font-family: 'Playfair Display', Georgia, serif;
        font-size: 16px;
        color: #541e29;
        margin: 0 0 4px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .kpp-quick-price-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
      }
      .kpp-quick-price {
        font-weight: 700;
        color: #541e29;
      }
      .kpp-quick-savings {
        font-size: 10.5px;
        color: #b91c1c;
        background: #fee2e2;
        padding: 2px 6px;
        border-radius: 3px;
        font-weight: 600;
      }
      .kpp-quick-step h4 {
        font-family: 'Playfair Display', Georgia, serif;
        font-size: 19px;
        color: #271d18;
        margin: 0 0 6px;
      }
      .kpp-quick-step p {
        font-size: 12.5px;
        color: #6b5c51;
        margin: 0 0 16px;
        line-height: 1.45;
      }
      .kpp-phone-box {
        display: flex;
        border: 1.5px solid #d9cec0;
        border-radius: 6px;
        overflow: hidden;
        margin-bottom: 16px;
        background: #fff;
      }
      .kpp-phone-prefix {
        background: #fdfaf6;
        padding: 12px 14px;
        font-size: 14px;
        font-weight: 600;
        color: #541e29;
        border-right: 1.5px solid #d9cec0;
        display: flex;
        align-items: center;
      }
      .kpp-phone-input {
        flex: 1;
        border: none;
        padding: 12px 14px;
        font-size: 15px;
        outline: none;
        font-family: inherit;
        letter-spacing: 0.05em;
        color: #271d18;
      }
      .kpp-phone-input:focus {
        background: #fffdfb;
      }
      .kpp-modal-btn {
        width: 100%;
        background: #541e29;
        color: #ffffff;
        border: none;
        border-radius: 4px;
        padding: 13px 18px;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        transition: background 0.18s;
      }
      .kpp-modal-btn:hover {
        background: #3e141d;
      }
      .kpp-modal-btn:disabled {
        opacity: 0.65;
        cursor: not-allowed;
      }
      .kpp-modal-status {
        font-size: 11.5px;
        margin-top: 10px;
        text-align: center;
        min-height: 16px;
      }
      .kpp-modal-status.error {
        color: #b91c1c;
      }
      .kpp-modal-status.success {
        color: #15803d;
      }
      
      /* Compact 6-Digit OTP Cells - Strictly confined, zero side-scrolling */
      .kpp-otp-row {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 6px;
        margin: 14px 0 18px;
        width: 100%;
        box-sizing: border-box;
      }
      .kpp-otp-cell {
        width: 40px;
        height: 48px;
        max-width: 42px;
        min-width: 0;
        flex: 1 1 40px;
        text-align: center;
        font-size: 20px;
        font-weight: 700;
        border: 1.5px solid #d9cec0;
        border-radius: 6px;
        outline: none;
        color: #541e29;
        background: #fff;
        padding: 0;
        box-sizing: border-box;
        transition: border-color 0.15s;
      }
      .kpp-otp-cell:focus {
        border-color: #541e29;
        box-shadow: 0 0 0 2px rgba(84,30,41,0.12);
      }
      .kpp-change-link {
        font-size: 11.5px;
        color: #b78a4d;
        background: none;
        border: none;
        padding: 0;
        cursor: pointer;
        text-decoration: underline;
      }
    `;
    document.head.appendChild(style);
  }

  // Build Modal DOM
  function createModalDOM() {
    if (document.getElementById('kppQuickCheckoutModal')) return;
    injectStyles();

    const overlay = document.createElement('div');
    overlay.id = 'kppQuickCheckoutModal';
    overlay.className = 'kpp-quick-overlay';
    overlay.setAttribute('aria-hidden', 'true');

    overlay.innerHTML = `
      <div class="kpp-quick-card" role="dialog" aria-modal="true">
        <button type="button" class="kpp-quick-close" id="kppQuickCloseBtn" aria-label="Close">&times;</button>
        
        <!-- Saree Summary Header (Image 8) -->
        <div class="kpp-quick-header">
          <img id="kppQuickSareeImg" class="kpp-quick-thumb" src="" alt="Selected Saree">
          <div class="kpp-quick-meta">
            <span class="kpp-quick-kicker" id="kppQuickSareeKicker">Pure Handlooms</span>
            <h3 class="kpp-quick-title" id="kppQuickSareeTitle">Handloom Saree</h3>
            <div class="kpp-quick-price-wrap">
              <span class="kpp-quick-price" id="kppQuickSareePrice">₹0</span>
              <span class="kpp-quick-savings" id="kppQuickSareeSavings">Special Price</span>
            </div>
          </div>
        </div>

        <!-- Step 1: Mobile Number Entry (Matching Image 8) -->
        <div class="kpp-quick-step" id="kppQuickStep1">
          <h4>Quick Checkout</h4>
          <p>Enter your 10-digit mobile number to verify and continue.</p>

          <form id="kppQuickPhoneForm">
            <div class="kpp-phone-box">
              <span class="kpp-phone-prefix">+91</span>
              <input type="tel" id="kppQuickPhoneInput" class="kpp-phone-input" placeholder="98765 43210" maxlength="10" inputmode="numeric" required autofocus>
            </div>
            <button type="submit" class="kpp-modal-btn" id="kppQuickSendOtpBtn">
              <span>Send Verification OTP</span> &rarr;
            </button>
          </form>
          <div class="kpp-modal-status" id="kppQuickStatus1"></div>
        </div>

        <!-- Step 2: 6-Digit OTP Entry -->
        <div class="kpp-quick-step" id="kppQuickStep2" style="display:none">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <h4>Verify Mobile</h4>
            <button type="button" class="kpp-change-link" id="kppQuickChangePhoneBtn">Change Mobile</button>
          </div>
          <p id="kppQuickTargetNotice">We sent a 6-digit verification code to your mobile phone.</p>

          <form id="kppQuickOtpForm">
            <div class="kpp-otp-row">
              <input type="text" class="kpp-otp-cell" maxlength="1" inputmode="numeric" required>
              <input type="text" class="kpp-otp-cell" maxlength="1" inputmode="numeric" required>
              <input type="text" class="kpp-otp-cell" maxlength="1" inputmode="numeric" required>
              <input type="text" class="kpp-otp-cell" maxlength="1" inputmode="numeric" required>
              <input type="text" class="kpp-otp-cell" maxlength="1" inputmode="numeric" required>
              <input type="text" class="kpp-otp-cell" maxlength="1" inputmode="numeric" required>
            </div>

            <button type="submit" class="kpp-modal-btn" id="kppQuickVerifyBtn">
              <span>Verify &amp; Continue to Checkout</span> &rarr;
            </button>
          </form>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;font-size:11.5px;color:#7b6c5f">
            <span id="kppQuickResendTimer">Resend in 45s</span>
            <button type="button" class="kpp-change-link" id="kppQuickResendBtn" style="display:none">Resend OTP</button>
          </div>
          <div class="kpp-modal-status" id="kppQuickStatus2"></div>
        </div>

      </div>
    `;

    document.body.appendChild(overlay);

    // Bind Close events
    document.getElementById('kppQuickCloseBtn').addEventListener('click', closeQuickModal);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeQuickModal();
    });

    // Bind Step 1 Form
    document.getElementById('kppQuickPhoneForm').addEventListener('submit', handlePhoneSubmit);

    // Bind Step 2 Form
    document.getElementById('kppQuickOtpForm').addEventListener('submit', handleOtpSubmit);

    // Change Phone Link
    document.getElementById('kppQuickChangePhoneBtn').addEventListener('click', () => {
      showStep(1);
    });

    // Resend OTP Link
    document.getElementById('kppQuickResendBtn').addEventListener('click', handleResendOtp);

    // Setup OTP cells keyboard navigation
    setupOtpCells();
  }

  function setupOtpCells() {
    const cells = document.querySelectorAll('.kpp-otp-cell');
    cells.forEach((cell, idx) => {
      cell.addEventListener('input', (e) => {
        const val = e.target.value.replace(/\D/g, '');
        e.target.value = val ? val[0] : '';
        if (val && idx < cells.length - 1) {
          cells[idx + 1].focus();
        }
      });

      cell.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !cell.value && idx > 0) {
          cells[idx - 1].focus();
        }
      });

      cell.addEventListener('paste', (e) => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
        if (pasted) {
          pasted.split('').forEach((digit, i) => {
            if (cells[i]) cells[i].value = digit;
          });
          const nextIdx = Math.min(pasted.length, cells.length - 1);
          cells[nextIdx].focus();
        }
      });
    });
  }

  function showStep(stepNum) {
    const s1 = document.getElementById('kppQuickStep1');
    const s2 = document.getElementById('kppQuickStep2');
    const st1 = document.getElementById('kppQuickStatus1');
    const st2 = document.getElementById('kppQuickStatus2');

    if (stepNum === 1) {
      if (s1) s1.style.display = 'block';
      if (s2) s2.style.display = 'none';
      if (st1) st1.textContent = '';
      setTimeout(() => document.getElementById('kppQuickPhoneInput')?.focus(), 80);
    } else {
      if (s1) s1.style.display = 'none';
      if (s2) s2.style.display = 'block';
      if (st2) st2.textContent = '';
      const cells = document.querySelectorAll('.kpp-otp-cell');
      cells.forEach(c => c.value = '');
      setTimeout(() => cells[0]?.focus(), 80);
    }
  }

  function startResendCountdown(durationSec = 45) {
    if (resendCountdownTimer) clearInterval(resendCountdownTimer);
    let left = durationSec;
    const timerEl = document.getElementById('kppQuickResendTimer');
    const resendBtn = document.getElementById('kppQuickResendBtn');
    if (resendBtn) resendBtn.style.display = 'none';

    if (timerEl) timerEl.textContent = `Resend in ${left}s`;

    resendCountdownTimer = setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(resendCountdownTimer);
        resendCountdownTimer = null;
        if (timerEl) timerEl.textContent = '';
        if (resendBtn) resendBtn.style.display = 'inline-block';
      } else {
        if (timerEl) timerEl.textContent = `Resend in ${left}s`;
      }
    }, 1000);
  }

  async function handlePhoneSubmit(e) {
    e.preventDefault();
    const phoneInput = document.getElementById('kppQuickPhoneInput');
    const statusEl = document.getElementById('kppQuickStatus1');
    const btn = document.getElementById('kppQuickSendOtpBtn');

    const clean = phoneInput.value.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10 || !/^[6-9]\d{9}$/.test(clean)) {
      statusEl.className = 'kpp-modal-status error';
      statusEl.textContent = 'Please enter a valid 10-digit Indian mobile number.';
      return;
    }

    activePhone = clean;
    btn.disabled = true;
    btn.innerHTML = '<span>Sending SMS...</span>';
    statusEl.className = 'kpp-modal-status';
    statusEl.textContent = 'Connecting to carrier gateway...';

    try {
      const res = await window.sendKppOtp(clean);
      if (res && res.success) {
        statusEl.textContent = '';
        document.getElementById('kppQuickTargetNotice').textContent = `We sent a 6-digit SMS verification code to +91 ${clean}.`;
        showStep(2);
        startResendCountdown(res.cooldownSec || 45);
      } else {
        statusEl.className = 'kpp-modal-status error';
        statusEl.textContent = res.error || 'Failed to send SMS. Please try again.';
      }
    } catch (err) {
      statusEl.className = 'kpp-modal-status error';
      statusEl.textContent = 'Unable to send SMS. Please check your connection.';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span>Send Verification OTP</span> &rarr;';
    }
  }

  async function handleResendOtp() {
    if (!activePhone) return;
    const statusEl = document.getElementById('kppQuickStatus2');
    statusEl.className = 'kpp-modal-status';
    statusEl.textContent = 'Resending SMS to +91 ' + activePhone + '...';

    try {
      const res = await window.sendKppOtp(activePhone);
      if (res && res.success) {
        statusEl.className = 'kpp-modal-status success';
        statusEl.textContent = '✓ New verification code sent to your mobile!';
        startResendCountdown(res.cooldownSec || 45);
      } else {
        statusEl.className = 'kpp-modal-status error';
        statusEl.textContent = res.error || 'Unable to resend OTP right now.';
      }
    } catch (e) {
      statusEl.className = 'kpp-modal-status error';
      statusEl.textContent = 'Unable to resend OTP. Please try again.';
    }
  }

  async function handleOtpSubmit(e) {
    e.preventDefault();
    const cells = document.querySelectorAll('.kpp-otp-cell');
    const otp = Array.from(cells).map(c => c.value.trim()).join('');
    const statusEl = document.getElementById('kppQuickStatus2');
    const btn = document.getElementById('kppQuickVerifyBtn');

    if (otp.length !== 6) {
      statusEl.className = 'kpp-modal-status error';
      statusEl.textContent = 'Please enter all 6 digits of the verification code.';
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span>Verifying code...</span>';
    statusEl.className = 'kpp-modal-status';
    statusEl.textContent = 'Confirming verification with server...';

    try {
      const res = await window.verifyKppOtp(activePhone, otp);
      if (res && res.success) {
        statusEl.className = 'kpp-modal-status success';
        statusEl.textContent = '✓ Verified! Redirecting directly to checkout...';

        // Save active customer session
        const profile = res.user || { phone: activePhone, fullName: 'Valued Patron' };
        if (window.setActiveCustomer) {
          window.setActiveCustomer({
            ...profile,
            token: res.sessionToken
          });
        }

        // Redirect directly to checkout.html with product ID!
        const targetId = activeProduct?.id || localStorage.getItem('kpp_selected_product_id') || '';
        setTimeout(() => {
          closeQuickModal();
          window.location.href = targetId
            ? `checkout.html?id=${encodeURIComponent(targetId)}`
            : 'checkout.html';
        }, 600);
      } else {
        statusEl.className = 'kpp-modal-status error';
        statusEl.textContent = res.error || 'Incorrect code. Please check your SMS and try again.';
        btn.disabled = false;
        btn.innerHTML = '<span>Verify &amp; Continue to Checkout</span> &rarr;';
      }
    } catch (err) {
      statusEl.className = 'kpp-modal-status error';
      statusEl.textContent = 'Verification error. Please try again.';
      btn.disabled = false;
      btn.innerHTML = '<span>Verify &amp; Continue to Checkout</span> &rarr;';
    }
  }

  function openQuickModal(productId) {
    createModalDOM();
    const all = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
    const product = all.find(p => p.id === productId) || all[0];
    if (!product) return;

    activeProduct = product;
    try {
      localStorage.setItem('kpp_selected_product_id', product.id);
    } catch (e) {}

    // 1. Check if user is ALREADY signed in
    const activeCustomer = window.KPPCustomer ? window.KPPCustomer.getActive() : (() => {
      try { return JSON.parse(localStorage.getItem('kpp-active-customer')); } catch(e) { return null; }
    })();

    if (activeCustomer && activeCustomer.phone) {
      // Returning signed-in user: go straight to checkout without prompt!
      window.location.href = `checkout.html?id=${encodeURIComponent(product.id)}`;
      return;
    }

    // 2. Unauthenticated Guest: show Image 8 modal popup
    document.getElementById('kppQuickSareeImg').src = product.image || 'assets/edit-one-model.png';
    document.getElementById('kppQuickSareeImg').alt = product.name || 'Pure Silk Saree';
    document.getElementById('kppQuickSareeKicker').textContent = product.collection || product.category || 'Pure Handlooms';
    document.getElementById('kppQuickSareeTitle').textContent = product.name || 'Silk Saree';
    document.getElementById('kppQuickSareePrice').textContent = `₹${(product.price || 0).toLocaleString('en-IN')}`;

    if (product.original_price && product.original_price > product.price) {
      const saveVal = product.original_price - product.price;
      document.getElementById('kppQuickSareeSavings').textContent = `Save ₹${saveVal.toLocaleString('en-IN')}`;
      document.getElementById('kppQuickSareeSavings').style.display = 'inline-block';
    } else {
      document.getElementById('kppQuickSareeSavings').style.display = 'none';
    }

    showStep(1);
    const overlay = document.getElementById('kppQuickCheckoutModal');
    overlay.classList.add('is-active');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeQuickModal() {
    const overlay = document.getElementById('kppQuickCheckoutModal');
    if (!overlay) return;
    overlay.classList.remove('is-active');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (resendCountdownTimer) {
      clearInterval(resendCountdownTimer);
      resendCountdownTimer = null;
    }
  }

  // Direct checkout redirection helper
  function directBuyNow(productId) {
    openQuickModal(productId);
  }

  // Global exposure
  window.openKPPBuyNow = directBuyNow;
  window.openQuickModal = openQuickModal;

  // Intercept click on any buy-now buttons across the page
  document.addEventListener('click', function(e) {
    const target = e.target.closest('[data-buy-now], .buy-now-button, [data-action="buy-now"], .product-buy-now-btn, #arBuyNowBtn');
    if (target) {
      e.preventDefault();
      e.stopPropagation();
      const id = target.dataset.buyNow || target.dataset.id || (window.activeProduct && window.activeProduct.id) || (window.selectedSaree && window.selectedSaree.id);
      openQuickModal(id);
    }
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createModalDOM);
  } else {
    createModalDOM();
  }

})(window);
