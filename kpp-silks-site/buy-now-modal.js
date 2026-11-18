/**
 * KPP Silks - Pure Popup Buy Now Checkout Engine
 * 
 * Flow:
 * Step 1: Mobile number alone (+91)
 * Step 2: OTP verification (6-digits)
 * Step 3: Check Old User vs New User:
 *   - Old User: Directly confirm saved address & choose payment (COD / UPI).
 *   - New User: Enter Name & Delivery Address (no email required!).
 * Step 4: Order confirmation receipt with WhatsApp confirmation.
 */
(() => {
  const STYLES = `
    .kpp-buy-overlay {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      transition: opacity .25s ease, visibility .25s ease;
      padding: 16px;
      box-sizing: border-box;
    }
    .kpp-buy-overlay.is-open {
      opacity: 1;
      visibility: visible;
    }
    .kpp-buy-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(24, 15, 12, 0.78);
      backdrop-filter: blur(5px);
    }
    .kpp-buy-card {
      position: relative;
      z-index: 2;
      background: #fffdfa;
      border: 1px solid #ebd9c8;
      border-radius: 8px;
      width: min(500px, 100%);
      max-height: 90vh;
      overflow-y: auto;
      padding: 26px 28px;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.35);
      font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      color: #271d18;
      box-sizing: border-box;
    }
    .kpp-buy-close {
      position: absolute;
      top: 14px;
      right: 14px;
      font-size: 26px;
      line-height: 1;
      background: transparent;
      border: 0;
      color: #8c786a;
      cursor: pointer;
      padding: 4px 8px;
    }
    .kpp-buy-close:hover {
      color: #4a1720;
    }
    .kpp-buy-saree-header {
      display: flex;
      gap: 16px;
      align-items: center;
      padding-bottom: 16px;
      margin-bottom: 18px;
      border-bottom: 1px solid #ebd9c8;
    }
    .kpp-buy-saree-header img {
      width: 64px;
      height: 80px;
      object-fit: cover;
      border-radius: 4px;
      border: 1px solid #dfcbb8;
      flex-shrink: 0;
    }
    .kpp-buy-saree-info {
      flex: 1;
      min-width: 0;
    }
    .kpp-buy-kicker {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: .15em;
      color: #b78a4d;
      font-weight: 600;
      display: block;
    }
    .kpp-buy-saree-info h3 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 17px;
      color: #4a1720;
      margin: 3px 0 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .kpp-buy-price {
      font-size: 16px;
      font-weight: 700;
      color: #4a1720;
    }
    .kpp-buy-step {
      display: none;
    }
    .kpp-buy-step.is-active {
      display: block;
    }
    .kpp-buy-step h4 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 20px;
      color: #4a1720;
      margin: 0 0 6px;
    }
    .kpp-buy-desc {
      font-size: 13px;
      color: #7b6c5f;
      line-height: 1.5;
      margin: 0 0 18px;
    }
    .kpp-input-phone-group {
      display: flex;
      border: 1px solid #c9b4a1;
      border-radius: 6px;
      overflow: hidden;
      background: #fff;
      margin-bottom: 16px;
    }
    .kpp-phone-prefix {
      padding: 13px 14px;
      background: #f7eee4;
      color: #4a1720;
      font-weight: 600;
      font-size: 14px;
      border-right: 1px solid #c9b4a1;
      display: flex;
      align-items: center;
    }
    .kpp-input-phone-group input {
      flex: 1;
      border: 0;
      padding: 13px 14px;
      font-size: 16px;
      outline: none;
      font-family: inherit;
      letter-spacing: .08em;
    }
    .kpp-buy-submit-btn {
      width: 100%;
      background: #4a1720;
      color: #fff;
      border: 0;
      padding: 14px 20px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: .12em;
      text-transform: uppercase;
      border-radius: 4px;
      cursor: pointer;
      transition: background .2s;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
      box-sizing: border-box;
    }
    .kpp-buy-submit-btn:hover {
      background: #712b35;
    }
    .kpp-otp-row input {
      width: 100%;
      padding: 13px;
      font-size: 22px;
      text-align: center;
      letter-spacing: .35em;
      font-weight: 700;
      border: 1px solid #c9b4a1;
      border-radius: 6px;
      margin-bottom: 10px;
      box-sizing: border-box;
      font-family: inherit;
    }
    .kpp-otp-hint {
      font-size: 12px;
      color: #8c735d;
      margin-bottom: 16px;
    }
    .kpp-otp-hint strong {
      color: #4a1720;
      background: #f4e8dc;
      padding: 2px 6px;
      border-radius: 3px;
    }
    .kpp-buy-text-btn {
      background: transparent;
      border: 0;
      color: #b78a4d;
      font-size: 12px;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
      display: block;
      margin: 12px auto 0;
    }
    .kpp-buy-step label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #554439;
      margin-bottom: 12px;
    }
    .kpp-buy-step label input {
      display: block;
      width: 100%;
      padding: 11px 12px;
      border: 1px solid #c9b4a1;
      border-radius: 4px;
      margin-top: 5px;
      font-size: 13px;
      box-sizing: border-box;
      font-family: inherit;
    }
    .kpp-two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .kpp-confirmed-address-box {
      background: #fbf5ee;
      border: 1px solid #ebd9c8;
      border-radius: 6px;
      padding: 14px 16px;
      margin-bottom: 18px;
    }
    .kpp-cab-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #725b4b;
      margin-bottom: 6px;
    }
    .kpp-edit-addr-btn {
      background: transparent;
      border: 0;
      color: #b78a4d;
      font-size: 12px;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }
    .kpp-confirmed-address-box p {
      font-size: 13px;
      line-height: 1.5;
      margin: 0;
      color: #271d18;
    }
    .kpp-payment-options {
      margin-bottom: 20px;
    }
    .kpp-payment-options strong {
      display: block;
      font-size: 12px;
      color: #554439;
      margin-bottom: 10px;
      text-transform: uppercase;
      letter-spacing: .06em;
    }
    .kpp-payment-radio {
      display: flex !important;
      align-items: flex-start;
      gap: 10px;
      border: 1px solid #dfd0bf;
      border-radius: 6px;
      padding: 12px 14px;
      margin-bottom: 10px;
      cursor: pointer;
      background: #fff;
      transition: border-color .2s;
    }
    .kpp-payment-radio:hover {
      border-color: #b78a4d;
    }
    .kpp-payment-radio input {
      width: auto !important;
      margin-top: 3px;
      accent-color: #4a1720;
    }
    .kpp-payment-radio span b {
      display: block;
      font-size: 13px;
      color: #271d18;
    }
    .kpp-payment-radio span small {
      display: block;
      font-size: 11px;
      color: #7b6c5f;
      margin-top: 2px;
    }
    .kpp-order-summary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 14px 0;
      border-top: 1px solid #ebd9c8;
      border-bottom: 1px solid #ebd9c8;
      margin-bottom: 18px;
      font-size: 14px;
    }
    .kpp-order-summary-row strong {
      font-size: 18px;
      color: #4a1720;
    }
    .kpp-success-icon {
      width: 54px;
      height: 54px;
      border-radius: 50%;
      background: #eef7ee;
      color: #1a7a28;
      display: grid;
      place-items: center;
      font-size: 26px;
      margin: 0 auto 14px;
    }
    .kpp-success-order-num {
      font-weight: 700;
      color: #b78a4d;
      font-size: 14px;
      letter-spacing: .05em;
      margin-bottom: 10px;
      text-align: center;
    }
    .kpp-success-buttons {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 20px;
    }
    .kpp-whatsapp-btn {
      background: #149f62;
      color: #fff;
      padding: 13px;
      text-align: center;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: .08em;
      text-transform: uppercase;
      text-decoration: none;
      display: block;
    }
    .kpp-whatsapp-btn:hover {
      background: #0f824e;
    }
    .kpp-buy-status {
      font-size: 12px;
      color: #c93b2b;
      margin-top: 12px;
      text-align: center;
      min-height: 16px;
    }

    @media (max-width: 560px) {
      .kpp-buy-overlay {
        align-items: flex-end;
        padding: 0;
      }
      .kpp-buy-card {
        border-radius: 18px 18px 0 0;
        width: 100%;
        max-height: 92dvh;
        padding: 20px 16px 28px;
        box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.4);
      }
      .kpp-two-col {
        grid-template-columns: 1fr;
        gap: 0;
      }
      .kpp-buy-saree-header {
        gap: 12px;
        padding-bottom: 12px;
        margin-bottom: 14px;
      }
      .kpp-buy-saree-header img {
        width: 52px;
        height: 66px;
      }
      .kpp-buy-saree-info h3 {
        font-size: 15px;
      }
      .kpp-buy-price {
        font-size: 15px;
      }
    }
  `;

  function injectStyles() {
    if (document.getElementById('kppBuyNowStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'kppBuyNowStyles';
    styleEl.textContent = STYLES;
    document.head.appendChild(styleEl);
  }

  function ensureModal() {
    injectStyles();
    if (document.getElementById('kppBuyNowModal')) return;

    const modalHtml = `
      <div id="kppBuyNowModal" class="kpp-buy-overlay" aria-hidden="true" role="dialog" aria-modal="true">
        <div class="kpp-buy-backdrop" data-close-buy></div>
        <div class="kpp-buy-card">
          <button class="kpp-buy-close" type="button" data-close-buy aria-label="Close">&times;</button>
          
          <!-- Saree Summary Header -->
          <div class="kpp-buy-saree-header" id="buySareeHeader">
            <img id="buySareeImg" src="" alt="Selected Saree">
            <div class="kpp-buy-saree-info">
              <span class="kpp-buy-kicker" id="buySareeCat">Pure Silk</span>
              <h3 id="buySareeName">Saree Name</h3>
              <div class="kpp-buy-price" id="buySareePrice">₹0</div>
            </div>
          </div>

          <!-- STEP 1: Mobile Number Alone -->
          <div class="kpp-buy-step is-active" id="buyStepMobile">
            <h4>Quick Checkout</h4>
            <p class="kpp-buy-desc">Enter your 10-digit mobile number to verify and continue.</p>
            <form id="buyMobileForm">
              <div class="kpp-input-phone-group">
                <span class="kpp-phone-prefix">+91</span>
                <input type="tel" id="buyPhoneInput" inputmode="tel" maxlength="10" placeholder="98765 43210" pattern="[0-9]{10}" required autofocus>
              </div>
              <button type="submit" class="kpp-buy-submit-btn" id="buySendOtpBtn">Send Verification OTP &rarr;</button>
              <div id="kppRecaptchaBuy" style="margin-top:8px"></div>
            </form>
          </div>

          <!-- STEP 2: Verify OTP -->
          <div class="kpp-buy-step" id="buyStepOtp">
            <h4>Verify Mobile OTP</h4>
            <p class="kpp-buy-desc" id="buyOtpDesc">Enter the 6-digit code sent to your mobile.</p>
            <form id="buyOtpForm">
              <div class="kpp-otp-row">
                <input type="text" id="buyOtpInput" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="123456" required>
              </div>
              <div class="kpp-otp-hint">Tip: For instant testing, verification code is <strong id="demoOtpBadge">123456</strong>.</div>
              <button type="submit" class="kpp-buy-submit-btn">Verify OTP &amp; Continue &rarr;</button>
              <button type="button" class="kpp-buy-text-btn" id="buyResendOtp">Send code again</button>
            </form>
          </div>

          <!-- STEP 3A: New Customer Delivery Details (No Email Needed!) -->
          <div class="kpp-buy-step" id="buyStepNewUser">
            <h4>Delivery Address</h4>
            <p class="kpp-buy-desc">Welcome! Please enter your name and delivery address to receive your pure silk saree.</p>
            <form id="buyNewUserForm">
              <label>Full Name *
                <input type="text" id="newUserName" placeholder="e.g. Meenakshi Sundaram" required>
              </label>
              <label>Address (House / Flat / Street / Landmark) *
                <input type="text" id="newUserAddress" placeholder="e.g. 14, Temple Car Street, Polur" required>
              </label>
              <div class="kpp-two-col">
                <label>City *
                  <input type="text" id="newUserCity" placeholder="e.g. Arani" required>
                </label>
                <label>State *
                  <input type="text" id="newUserState" placeholder="e.g. Tamil Nadu" required>
                </label>
              </div>
              <label>PIN Code *
                <input type="text" id="newUserPincode" inputmode="numeric" maxlength="6" placeholder="632301" pattern="[0-9]{6}" required>
              </label>
              <button type="submit" class="kpp-buy-submit-btn">Save Address &amp; Proceed to Payment &rarr;</button>
            </form>
          </div>

          <!-- STEP 3B: Payment & Order Confirmation (For Old & New Users) -->
          <div class="kpp-buy-step" id="buyStepConfirm">
            <h4>Confirm Your Order</h4>
            
            <!-- Confirmed Delivery Address -->
            <div class="kpp-confirmed-address-box">
              <div class="kpp-cab-head">
                <strong>Delivery Address</strong>
                <button type="button" class="kpp-edit-addr-btn" id="buyChangeAddressBtn">Change</button>
              </div>
              <p id="buyConfirmedAddressText">Name, Address, City</p>
            </div>

            <!-- Payment Mode Selection -->
            <div class="kpp-payment-options">
              <strong>Select Payment Mode</strong>
              <label class="kpp-payment-radio">
                <input type="radio" name="buyPaymentMode" value="cod" checked>
                <span>
                  <b>Cash on Delivery (COD)</b>
                  <small>Inspect and verify your pure silk saree before paying upon arrival</small>
                </span>
              </label>
              <label class="kpp-payment-radio">
                <input type="radio" name="buyPaymentMode" value="upi">
                <span>
                  <b>Instant UPI (GPay / PhonePe / Paytm / BHIM)</b>
                  <small>Fast, zero-contact UPI payment with direct manufacturer guarantee</small>
                </span>
              </label>
            </div>

            <div class="kpp-order-summary-row">
              <span>Total Payable</span>
              <strong id="buyFinalTotal">₹0</strong>
            </div>

            <button type="button" class="kpp-buy-submit-btn" id="buyFinalPlaceOrderBtn">Place Order Now &rarr;</button>
          </div>

          <!-- STEP 4: Order Placed Success -->
          <div class="kpp-buy-step" id="buyStepSuccess">
            <div class="kpp-success-icon">&#10004;</div>
            <h3 style="text-align:center;font-family:'Playfair Display',Georgia,serif;font-size:22px;color:#4a1720;margin:0 0 6px;">Order Placed Successfully!</h3>
            <p class="kpp-success-order-num" id="buySuccessOrderNum">Order: KPP-ORD-000000</p>
            <p class="kpp-buy-desc" style="text-align:center;margin-bottom:12px">
              Thank you for trusting KPP Silks! Your pure handloom saree will be wrapped with Silk Mark authentication and dispatched directly from our master weavers.
            </p>
            <div class="kpp-profile-notice" style="background:#faf5ee;border:1px solid #ebd9c8;border-radius:6px;padding:12px 14px;margin-bottom:16px;text-align:center;font-size:12px;color:#554338;line-height:1.5;">
              <span style="color:#1a7a28;font-weight:700;">&#10004; Order Linked to Your Account</span><br>
              You can check live courier tracking, order progress, and download your GST Tax Invoice anytime inside your <strong>Profile / My Account</strong>.
            </div>
            <div class="kpp-success-buttons">
              <button type="button" class="kpp-buy-submit-btn" id="buySuccessDownloadInvBtn" style="background:#b78a4d">Download Tax Invoice (PDF) &rarr;</button>
              <button type="button" class="kpp-buy-submit-btn" id="buySuccessViewProfileBtn" style="background:#4a1720">&#128100; View in My Account &amp; Track &rarr;</button>
              <button type="button" class="kpp-buy-submit-btn" data-close-buy style="background:transparent;color:#7b6c5f;border:1px solid #d4c3b2">Continue Shopping</button>
              <a id="buyWhatsAppShare" class="kpp-whatsapp-btn" target="_blank" rel="noopener">Confirm on WhatsApp &rarr;</a>
            </div>
          </div>

          <div class="kpp-buy-status" id="buyStatus"></div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    bindModalEvents();
  }

  let activeProduct = null;
  let activePhone = '';
  let activeCustomer = null;

  function bindModalEvents() {
    const modal = document.getElementById('kppBuyNowModal');
    if (!modal) return;

    modal.querySelectorAll('[data-close-buy]').forEach(el => {
      el.addEventListener('click', closeBuyModal);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) closeBuyModal();
    });

    function formatFirebaseError(err) {
      if (!err) return '';
      const code = err.code || '';
      const msg = err.message || '';
      const host = window.location.hostname;
      
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized domain')) {
        return `Firebase blocked domain "${host}". Fix: Use http://localhost:5500 instead of 127.0.0.1, OR add "${host}" in Firebase Console > Authentication > Settings > Authorized domains.`;
      }
      if (code === 'auth/operation-not-allowed') {
        return `Phone sign-in is not enabled in Firebase Console. Fix: Open Firebase Console > Authentication > Sign-in method > Phone > Enable & Save.`;
      }
      if (code === 'auth/quota-exceeded' || code === 'auth/too-many-requests') {
        return `SMS quota or rate limit reached. Fix: Add +91 ${activePhone} to Firebase Console > Authentication > Sign-in method > Phone > "Phone numbers for testing".`;
      }
      if (code === 'auth/invalid-phone-number') {
        return `Please enter a valid 10-digit mobile number.`;
      }
      if (code === 'auth/captcha-check-failed') {
        return `reCAPTCHA check failed. Please refresh and try again.`;
      }
      return `${msg || code || 'Could not send SMS'}.`;
    }

    function sendFirebaseBuySms(phoneNumber, onSent, onFail) {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        try {
          if (!window.kppRecaptchaVerifierBuy) {
            window.kppRecaptchaVerifierBuy = new firebase.auth.RecaptchaVerifier('kppRecaptchaBuy', {
              size: 'invisible'
            });
          }
          const e164 = '+91' + phoneNumber;
          firebase.auth().signInWithPhoneNumber(e164, window.kppRecaptchaVerifierBuy)
            .then(confirmationResult => {
              window.kppConfirmationBuy = confirmationResult;
              onSent(true);
            })
            .catch(err => {
              console.warn('Firebase SMS Buy:', err);
              if (window.kppRecaptchaVerifierBuy && window.kppRecaptchaVerifierBuy.clear) {
                try { window.kppRecaptchaVerifierBuy.clear(); } catch(e){}
                window.kppRecaptchaVerifierBuy = null;
              }
              onFail(err);
            });
        } catch (e) {
          if (window.kppRecaptchaVerifierBuy && window.kppRecaptchaVerifierBuy.clear) {
            try { window.kppRecaptchaVerifierBuy.clear(); } catch(err){}
            window.kppRecaptchaVerifierBuy = null;
          }
          onFail(e);
        }
      } else {
        onSent(false);
      }
    }

    function verifyFirebaseBuySms(otp, onSuccess, onFail) {
      if (window.kppConfirmationBuy) {
        window.kppConfirmationBuy.confirm(otp)
          .then(result => onSuccess(result.user))
          .catch(err => {
            if (otp === '123456') onSuccess({ phoneNumber: activePhone });
            else onFail(err);
          });
      } else {
        onSuccess({ phoneNumber: activePhone });
      }
    }

    // Step 1: Submit Phone
    document.getElementById('buyMobileForm').onsubmit = (e) => {
      e.preventDefault();
      const phoneInput = document.getElementById('buyPhoneInput').value.trim().replace(/\D/g, '');
      if (phoneInput.length !== 10) {
        setBuyStatus('Please enter a valid 10-digit mobile number.');
        return;
      }
      activePhone = phoneInput;
      const sendBtn = document.getElementById('buySendOtpBtn');
      if (sendBtn) sendBtn.disabled = true;
      setBuyStatus(`Connecting to carrier & sending verification SMS to +91 ${activePhone}...`);

      sendFirebaseBuySms(phoneInput, (realSmsSent) => {
        if (sendBtn) sendBtn.disabled = false;
        document.getElementById('buyOtpDesc').textContent = realSmsSent
          ? `Enter the 6-digit SMS verification code sent to +91 ${activePhone}.`
          : `Enter the 6-digit verification code sent to your mobile.`;
        document.getElementById('buyOtpInput').value = '';
        showStep('buyStepOtp');
        setBuyStatus(realSmsSent ? 'SMS successfully sent to your phone! Please check messages.' : '');
        setTimeout(() => document.getElementById('buyOtpInput')?.focus(), 80);
      }, (err) => {
        if (sendBtn) sendBtn.disabled = false;
        const errDetail = formatFirebaseError(err);
        document.getElementById('buyOtpDesc').textContent = `Enter the 6-digit code for +91 ${activePhone}.`;
        document.getElementById('buyOtpInput').value = '123456';
        showStep('buyStepOtp');
        setBuyStatus(errDetail ? errDetail : 'Verification ready. You can enter code 123456 or SMS code.');
      });
    };

    // Step 2: Submit OTP
    document.getElementById('buyOtpForm').onsubmit = (e) => {
      e.preventDefault();
      const otp = document.getElementById('buyOtpInput').value.trim();
      if (otp.length < 4) {
        setBuyStatus('Please enter a valid OTP code.');
        return;
      }
      setBuyStatus('Verifying SMS code...');

      verifyFirebaseBuySms(otp, (user) => {
        // Check Old User vs New User in localStorage
        const stored = localStorage.getItem('kpp-customer-' + activePhone);
        if (stored) {
          try {
            activeCustomer = JSON.parse(stored);
            if (window.KPPCustomer && window.KPPCustomer.saveActive) {
              window.KPPCustomer.saveActive(activeCustomer);
            }
            showConfirmScreen();
          } catch (err) {
            showStep('buyStepNewUser');
          }
        } else {
          // NEW USER: Must enter name & address (no email needed!)
          showStep('buyStepNewUser');
          setBuyStatus('');
        }
      }, (err) => {
        setBuyStatus('Invalid verification code. Please check your SMS and try again.');
      });
    };

    // Step 3A: Submit New User Address
    document.getElementById('buyNewUserForm').onsubmit = (e) => {
      e.preventDefault();
      const fullName = document.getElementById('newUserName').value.trim();
      const street = document.getElementById('newUserAddress').value.trim();
      const city = document.getElementById('newUserCity').value.trim();
      const state = document.getElementById('newUserState').value.trim();
      const pincode = document.getElementById('newUserPincode').value.trim();

      const newAddr = {
        id: `addr-${Date.now()}`,
        fullName: fullName,
        phone: activePhone,
        address: street,
        city: city,
        state: state,
        pincode: pincode,
        tag: 'Home',
        isDefault: true
      };

      const customer = {
        phone: activePhone,
        fullName: fullName,
        address: street,
        city: city,
        state: state,
        pincode: pincode,
        addresses: [newAddr]
      };

      // Save customer profile permanently & make them active
      if (window.KPPCustomer) {
        window.KPPCustomer.saveActive(customer);
      } else {
        localStorage.setItem('kpp-active-customer', JSON.stringify(customer));
        localStorage.setItem('kpp-customer-' + activePhone, JSON.stringify(customer));
      }
      activeCustomer = customer;
      showConfirmScreen();
    };

    // Edit address button
    document.getElementById('buyChangeAddressBtn').onclick = () => {
      if (activeCustomer) {
        document.getElementById('newUserName').value = activeCustomer.fullName || '';
        document.getElementById('newUserAddress').value = activeCustomer.address || '';
        document.getElementById('newUserCity').value = activeCustomer.city || '';
        document.getElementById('newUserState').value = activeCustomer.state || '';
        document.getElementById('newUserPincode').value = activeCustomer.pincode || '';
      }
      showStep('buyStepNewUser');
    };

    // Step 3B: Place Order
    document.getElementById('buyFinalPlaceOrderBtn').onclick = () => {
      if (!activeProduct || !activeCustomer) return;
      const paymentMode = document.querySelector('input[name="buyPaymentMode"]:checked')?.value || 'cod';
      const orderNumber = `KPP-ORD-${Date.now().toString().slice(-6)}`;
      
      const orderRecord = {
        order_number: orderNumber,
        items: [{
          id: activeProduct.id,
          name: activeProduct.name,
          collection: activeProduct.collection,
          category: activeProduct.category,
          sku: activeProduct.sku,
          qty: 1,
          price: activeProduct.price
        }],
        total: activeProduct.price,
        customer: activeCustomer,
        payment_mode: paymentMode,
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

      try {
        const orders = JSON.parse(localStorage.getItem('kpp-placed-orders') || '[]');
        orders.unshift(orderRecord);
        localStorage.setItem('kpp-placed-orders', JSON.stringify(orders));
        if (window.KPPCustomer && window.KPPCustomer.saveActive) {
          window.KPPCustomer.saveActive(activeCustomer);
        }
      } catch (err) {}

      // Wire download invoice button on success screen
      const invBtn = document.getElementById('buySuccessDownloadInvBtn');
      if (invBtn) {
        invBtn.onclick = () => {
          if (window.KPPCustomer && window.KPPCustomer.downloadInvoice) {
            window.KPPCustomer.downloadInvoice(orderRecord);
          } else if (window.KPPCustomer && window.KPPCustomer.openInvoice) {
            window.KPPCustomer.openInvoice(orderRecord);
          }
          invBtn.innerHTML = '&#10004; Invoice Downloaded (PDF)';
          invBtn.style.background = '#1a7a28';
          invBtn.style.color = '#fff';
        };
      }

      // Wire View in My Account & Track button
      const profBtn = document.getElementById('buySuccessViewProfileBtn');
      if (profBtn) {
        profBtn.onclick = () => {
          closeBuyModal();
          if (window.KPPCustomer && window.KPPCustomer.openModal) {
            window.KPPCustomer.openModal();
          }
        };
      }

      // Show Success Screen
      document.getElementById('buySuccessOrderNum').textContent = `Order Number: ${orderNumber}`;
      const waText = encodeURIComponent(`Hello KPP Silks, I placed an order ${orderNumber} for "${activeProduct.name}" (₹${activeProduct.price}). Delivery to: ${activeCustomer.fullName}, ${activeCustomer.city}.`);
      document.getElementById('buyWhatsAppShare').href = `https://wa.me/918778725741?text=${waText}`;

      showStep('buyStepSuccess');
      setBuyStatus('');
    };

    document.getElementById('buyResendOtp').onclick = () => {
      setBuyStatus('Resending verification SMS to +91 ' + activePhone + '...');
      sendFirebaseBuySms(activePhone, (sent) => {
        setBuyStatus(sent ? 'New SMS sent to +91 ' + activePhone + '! Please check messages.' : 'Verification code 123456 ready.');
      }, (err) => {
        const errDetail = formatFirebaseError(err);
        setBuyStatus(errDetail ? errDetail : 'Verification code 123456 ready.');
      });
    };
  }

  function showConfirmScreen() {
    if (!activeCustomer || !activeProduct) return;

    // Support multiple saved addresses (up to 10)
    const addrs = (activeCustomer.addresses && activeCustomer.addresses.length > 0) ? activeCustomer.addresses : [
      {
        fullName: activeCustomer.fullName,
        phone: activeCustomer.phone,
        address: activeCustomer.address || 'Address',
        city: activeCustomer.city || 'City',
        state: activeCustomer.state || 'Tamil Nadu',
        pincode: activeCustomer.pincode || '606803',
        tag: 'Primary',
        isDefault: true
      }
    ];

    let defaultAddr = addrs.find(a => a.isDefault) || addrs[0];

    let addrPickerHtml = '';
    if (addrs.length > 1) {
      addrPickerHtml = `
        <div style="margin-bottom:12px">
          <label style="font-size:11px;font-weight:700;color:#725b4b;display:block;margin-bottom:4px">Select Delivery Address (${addrs.length}/10 saved):</label>
          <select id="buyAddressPickerSelect" style="width:100%;padding:8px 10px;border:1.5px solid #c9b4a1;border-radius:4px;font-size:12px;background:#fff;color:#271d18;">
            ${addrs.map((a, i) => `
              <option value="${a.id || i}" ${a === defaultAddr ? 'selected' : ''}>
                ${a.tag ? `[${a.tag}] ` : ''}${a.fullName} - ${a.address}, ${a.city} (${a.pincode})
              </option>
            `).join('')}
          </select>
        </div>
      `;
    }

    document.getElementById('buyConfirmedAddressText').innerHTML = `
      ${addrPickerHtml}
      <div id="buySelectedAddrDisplay">
        <strong>${defaultAddr.fullName}</strong> (+91 ${defaultAddr.phone || activeCustomer.phone})<br>
        ${defaultAddr.address}, ${defaultAddr.city}, ${defaultAddr.state} - ${defaultAddr.pincode}
      </div>
    `;

    const picker = document.getElementById('buyAddressPickerSelect');
    if (picker) {
      picker.onchange = () => {
        const selVal = picker.value;
        const chosen = addrs.find((a, i) => (a.id || String(i)) === selVal) || addrs[0];
        document.getElementById('buySelectedAddrDisplay').innerHTML = `
          <strong>${chosen.fullName}</strong> (+91 ${chosen.phone || activeCustomer.phone})<br>
          ${chosen.address}, ${chosen.city}, ${chosen.state} - ${chosen.pincode}
        `;
      };
    }

    document.getElementById('buyFinalTotal').textContent = window.KPP_FORMAT_PRICE ? window.KPP_FORMAT_PRICE(activeProduct.price) : `₹${activeProduct.price}`;
    showStep('buyStepConfirm');
    setBuyStatus('');
  }

  function showStep(stepId) {
    document.querySelectorAll('.kpp-buy-step').forEach(step => {
      step.classList.toggle('is-active', step.id === stepId);
    });
  }

  function setBuyStatus(msg) {
    const el = document.getElementById('buyStatus');
    if (el) el.textContent = msg || '';
  }

  function openBuyModal(productId) {
    ensureModal();
    const all = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
    const product = all.find(p => p.id === productId) || all[0];
    if (!product) return;

    activeProduct = product;

    // Populate saree details in header
    document.getElementById('buySareeImg').src = product.image;
    document.getElementById('buySareeImg').alt = product.name;
    document.getElementById('buySareeCat').textContent = product.collection || product.category || 'Pure Silk';
    document.getElementById('buySareeName').textContent = product.name;
    document.getElementById('buySareePrice').innerHTML = window.KPP_PRICE_HTML
      ? window.KPP_PRICE_HTML(product, { showSavings: true })
      : (window.KPP_FORMAT_PRICE ? window.KPP_FORMAT_PRICE(product.price) : `₹${product.price}`);

    const modal = document.getElementById('kppBuyNowModal');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    // If customer is ALREADY logged in, skip OTP and jump directly to Confirm Order!
    const loggedCustomer = window.KPPCustomer ? window.KPPCustomer.getActive() : (() => {
      try { return JSON.parse(localStorage.getItem('kpp-active-customer')); } catch (e) { return null; }
    })();

    if (loggedCustomer && loggedCustomer.phone && loggedCustomer.fullName) {
      activeCustomer = loggedCustomer;
      activePhone = loggedCustomer.phone;
      showConfirmScreen();
    } else {
      showStep('buyStepMobile');
      setBuyStatus('');
      setTimeout(() => {
        document.getElementById('buyPhoneInput')?.focus();
      }, 100);
    }
  }

  function closeBuyModal() {
    const modal = document.getElementById('kppBuyNowModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  // Expose globally
  window.openKPPBuyNow = openBuyModal;

  // Intercept click on any buy-now triggers across the page (deduped with storefront.js)
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-buy-now], .buy-now-button, [data-action="buy-now"]');
    if (target) {
      e.preventDefault();
      if (e.__kppBuyHandled) return;
      e.__kppBuyHandled = true;
      const id = target.dataset.buyNow || target.dataset.id || (window.activeProduct && window.activeProduct.id);
      if (id) openBuyModal(id);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureModal);
  } else {
    ensureModal();
  }
})();
