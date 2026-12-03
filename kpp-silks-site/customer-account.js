/**
 * KPP Silks - Customer Account, Multi-Address & Auto-Invoice Tracking Engine
 * Features:
 * 1. Synchronized Header: Replaces "Sign in" with Customer's First Name across all pages.
 * 2. Mobile Number + OTP Login / Registration Modal.
 * 3. Customer Dashboard with 3 Tabs:
 *    - Saved Addresses: STRICT LIMIT UP TO 10 ADDRESSES with clear user intimation alert when 10 is reached.
 *    - My Orders: Full order details, live 5-stage handloom tracking timeline, courier AWB status.
 *    - Automatic Tax Invoice Generator & Download: Generates official GST Tax Invoice dynamically according to order details.
 *    - My Wishlist: Saved handloom sarees with instant 1-click checkout.
 */
(() => {
  const STYLES = `
    /* Modal Overlay */
    .kpp-account-overlay {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      box-sizing: border-box;
    }
    .kpp-account-overlay.is-open {
      display: flex !important;
    }
    .kpp-account-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(24, 15, 12, 0.82);
      backdrop-filter: blur(6px);
    }
    .kpp-account-card {
      position: relative;
      z-index: 2;
      background: #fffdfa;
      border: 1px solid #ebd9c8;
      border-radius: 8px;
      width: min(780px, 100%);
      max-height: 90vh;
      overflow-y: auto;
      padding: 26px 30px;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.4);
      font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      color: #271d18;
      box-sizing: border-box;
    }
    .kpp-account-close {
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
    .kpp-account-close:hover {
      color: #4a1720;
    }

    /* Brand Header in Login View */
    .kpp-acct-brand-head {
      text-align: center;
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid #ebd9c8;
    }
    .kpp-acct-kicker {
      font-size: 11px;
      letter-spacing: .2em;
      text-transform: uppercase;
      color: #b78a4d;
      font-weight: 700;
      display: block;
      margin-bottom: 4px;
    }
    .kpp-acct-brand-head h2 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 24px;
      color: #4a1720;
      margin: 0 0 6px;
    }
    .kpp-acct-brand-head p {
      font-size: 13px;
      color: #7b6c5f;
      margin: 0;
      line-height: 1.5;
    }

    /* Login Form Elements */
    .kpp-acct-step {
      display: none;
    }
    .kpp-acct-step.is-active {
      display: block;
    }
    .kpp-input-phone-group {
      display: flex;
      border: 1px solid #c9b4a1;
      border-radius: 6px;
      overflow: hidden;
      background: #fff;
      margin: 16px 0;
    }
    .kpp-phone-prefix {
      padding: 12px 14px;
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
      padding: 12px 14px;
      font-size: 16px;
      outline: none;
      font-family: inherit;
    }
    .kpp-acct-btn {
      width: 100%;
      background: #4a1720;
      color: #fff;
      border: 0;
      padding: 13px 20px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: .1em;
      text-transform: uppercase;
      border-radius: 4px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background .2s;
    }
    .kpp-acct-btn:hover {
      background: #712b35;
    }
    .kpp-acct-btn:disabled {
      background: #c5b8ac;
      cursor: not-allowed;
    }
    .kpp-acct-otp-input {
      width: 100%;
      padding: 12px;
      font-size: 22px;
      text-align: center;
      letter-spacing: .35em;
      font-weight: 700;
      border: 1px solid #c9b4a1;
      border-radius: 6px;
      margin: 16px 0 10px;
      box-sizing: border-box;
      font-family: inherit;
    }
    .kpp-acct-hint {
      font-size: 12px;
      color: #8c735d;
      margin-bottom: 16px;
      text-align: center;
    }
    .kpp-acct-hint strong {
      color: #4a1720;
      background: #f4e8dc;
      padding: 2px 6px;
      border-radius: 3px;
    }
    .kpp-acct-status {
      font-size: 12px;
      color: #c93b2b;
      margin-top: 10px;
      text-align: center;
      min-height: 16px;
    }

    /* Dashboard Header */
    .kpp-account-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding-bottom: 16px;
      border-bottom: 1px solid #ebd9c8;
      margin-bottom: 18px;
    }
    .kpp-account-greet h2 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 24px;
      color: #4a1720;
      margin: 0 0 4px;
    }
    .kpp-account-phone {
      font-size: 13px;
      color: #817265;
    }
    .kpp-signout-btn {
      background: transparent;
      border: 1px solid #d4c2b0;
      color: #7b2934;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: .08em;
      text-transform: uppercase;
      padding: 8px 14px;
      border-radius: 4px;
      cursor: pointer;
      transition: background .2s;
    }
    .kpp-signout-btn:hover {
      background: #f8ecee;
      border-color: #7b2934;
    }

    /* Tabs Navigation */
    .kpp-account-tabs {
      display: flex;
      gap: 10px;
      border-bottom: 2px solid #ebd9c8;
      margin-bottom: 20px;
      overflow-x: auto;
    }
    .kpp-tab-btn {
      background: transparent;
      border: 0;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 600;
      color: #7b6b5e;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      margin-bottom: -2px;
      white-space: nowrap;
      transition: color .2s, border-color .2s;
    }
    .kpp-tab-btn.is-active {
      color: #4a1720;
      border-color: #4a1720;
    }
    .kpp-tab-btn .badge {
      display: inline-block;
      padding: 2px 7px;
      font-size: 10px;
      border-radius: 12px;
      background: #f1dfc5;
      color: #4a1720;
      margin-left: 5px;
    }

    /* Tab Panes */
    .kpp-tab-pane {
      display: none;
    }
    .kpp-tab-pane.is-active {
      display: block;
    }

    /* Addresses Section */
    .kpp-address-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }
    .kpp-address-header h3 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 19px;
      color: #4a1720;
      margin: 0;
    }
    .kpp-add-addr-btn {
      background: #4a1720;
      color: #fff;
      border: 0;
      padding: 9px 16px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: .08em;
      border-radius: 4px;
      cursor: pointer;
    }
    .kpp-add-addr-btn:hover {
      background: #712b35;
    }
    .kpp-add-addr-btn:disabled {
      background: #c5b8ac;
      cursor: not-allowed;
    }

    /* 10-Address Limit Alert / Intimation */
    .kpp-limit-alert {
      background: #fff8eb;
      border: 1.5px solid #d4982a;
      color: #7d5415;
      padding: 14px 18px;
      border-radius: 6px;
      font-size: 13px;
      line-height: 1.55;
      margin-bottom: 18px;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      box-shadow: 0 4px 14px rgba(183, 138, 77, 0.12);
    }
    .kpp-limit-alert-icon {
      font-size: 20px;
      line-height: 1;
      flex-shrink: 0;
    }

    /* Address Grid & Cards */
    .kpp-address-list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
      margin-bottom: 16px;
    }
    @media(max-width: 600px) {
      .kpp-address-list { grid-template-columns: 1fr; }
    }
    .kpp-addr-card {
      background: #fff;
      border: 1.5px solid #ebd9c8;
      border-radius: 6px;
      padding: 14px 16px;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .kpp-addr-card.is-default {
      border-color: #4a1720;
      background: #fdfbf7;
    }
    .kpp-addr-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 6px;
    }
    .kpp-addr-name {
      font-weight: 700;
      font-size: 14px;
      color: #271d18;
    }
    .kpp-default-badge {
      font-size: 9px;
      letter-spacing: .08em;
      text-transform: uppercase;
      background: #4a1720;
      color: #fff;
      padding: 2px 7px;
      border-radius: 10px;
      font-weight: 700;
    }
    .kpp-addr-text {
      font-size: 12px;
      line-height: 1.55;
      color: #55443a;
      margin: 4px 0 10px;
    }
    .kpp-addr-phone {
      font-size: 12px;
      color: #8c7664;
      margin-bottom: 12px;
    }
    .kpp-addr-actions {
      display: flex;
      gap: 12px;
      align-items: center;
      border-top: 1px solid #f1dfc5;
      padding-top: 10px;
      margin-top: auto;
    }
    .kpp-addr-actions button {
      background: transparent;
      border: 0;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      padding: 0;
    }
    .kpp-addr-edit { color: #b78a4d; }
    .kpp-addr-delete { color: #b73228; }
    .kpp-addr-set-default { color: #4a1720; text-decoration: underline; margin-left: auto; }

    /* Address Form */
    .kpp-address-form-box {
      background: #fdfaf6;
      border: 1px solid #e7d8c6;
      border-radius: 6px;
      padding: 18px 20px;
      margin-bottom: 20px;
    }
    .kpp-address-form-box h4 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 17px;
      color: #4a1720;
      margin: 0 0 12px;
    }
    .kpp-address-form-box form label {
      display: block;
      font-size: 11px;
      font-weight: 600;
      color: #554439;
      margin-bottom: 10px;
    }
    .kpp-address-form-box form input {
      display: block;
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #c9b4a1;
      border-radius: 4px;
      margin-top: 4px;
      font-size: 13px;
      box-sizing: border-box;
      font-family: inherit;
    }
    .kpp-form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .kpp-form-actions {
      display: flex;
      gap: 10px;
      margin-top: 14px;
    }
    .kpp-save-btn {
      background: #4a1720;
      color: #fff;
      border: 0;
      padding: 11px 20px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: .08em;
      border-radius: 4px;
      cursor: pointer;
    }
    .kpp-cancel-btn {
      background: transparent;
      border: 1px solid #d4c2b0;
      color: #7b6b5e;
      padding: 11px 18px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      border-radius: 4px;
      cursor: pointer;
    }

    /* Orders Section & Rich Card */
    .kpp-orders-list {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .kpp-order-item {
      background: #fff;
      border: 1.5px solid #ebd9c8;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.03);
    }
    .kpp-order-item-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 12px;
      border-bottom: 1px solid #f1dfc5;
      margin-bottom: 16px;
      flex-wrap: wrap;
      gap: 8px;
    }
    .kpp-order-id-group {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .kpp-order-id {
      font-weight: 700;
      color: #4a1720;
      font-size: 15px;
      letter-spacing: .04em;
    }
    .kpp-order-date {
      font-size: 12px;
      color: #8c7664;
    }
    .kpp-order-status-badge {
      background: #eef7ee;
      color: #1a7a28;
      padding: 4px 10px;
      border-radius: 14px;
      font-weight: 600;
      font-size: 11px;
      letter-spacing: .04em;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .kpp-order-body {
      display: flex;
      gap: 18px;
      align-items: flex-start;
      margin-bottom: 18px;
    }
    .kpp-order-thumb {
      width: 76px;
      height: 96px;
      object-fit: cover;
      border-radius: 4px;
      border: 1px solid #e7d8c6;
      flex-shrink: 0;
    }
    .kpp-order-details {
      flex: 1;
      min-width: 0;
    }
    .kpp-order-cat-tag {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: .15em;
      color: #b78a4d;
      font-weight: 700;
      display: block;
      margin-bottom: 2px;
    }
    .kpp-order-title {
      font-weight: 700;
      font-size: 16px;
      color: #271d18;
      margin-bottom: 6px;
      font-family: 'Playfair Display', Georgia, serif;
    }
    .kpp-order-price-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin-bottom: 6px;
    }
    .kpp-order-price {
      font-weight: 700;
      color: #4a1720;
      font-size: 16px;
    }
    .kpp-order-tax-note {
      font-size: 11px;
      color: #817265;
    }
    .kpp-order-addr-preview {
      font-size: 12px;
      color: #554439;
      line-height: 1.5;
      background: #faf6f0;
      padding: 8px 12px;
      border-radius: 4px;
      border-left: 3px solid #b78a4d;
      margin-top: 8px;
    }

    /* 5-Milestone Tracking Progress Bar */
    .kpp-tracker-box {
      background: #fdfbf7;
      border: 1px solid #f1dfc5;
      border-radius: 6px;
      padding: 14px 16px;
      margin-bottom: 16px;
    }
    .kpp-tracker-title {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      font-weight: 700;
      color: #4a1720;
      margin-bottom: 14px;
    }
    .kpp-tracker-steps {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      position: relative;
      margin-bottom: 12px;
    }
    .kpp-tracker-step {
      text-align: center;
      position: relative;
      font-size: 10px;
      color: #8c7664;
    }
    .kpp-tracker-step.is-done {
      color: #1a7a28;
      font-weight: 700;
    }
    .kpp-tracker-step.is-current {
      color: #b78a4d;
      font-weight: 700;
    }
    .kpp-step-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #e5d9cd;
      margin: 0 auto 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      color: #fff;
      font-weight: 700;
      position: relative;
      z-index: 2;
    }
    .kpp-tracker-step.is-done .kpp-step-dot {
      background: #1a7a28;
    }
    .kpp-tracker-step.is-current .kpp-step-dot {
      background: #b78a4d;
      box-shadow: 0 0 0 3px rgba(183, 138, 77, 0.25);
    }
    .kpp-tracker-step::before {
      content: '';
      position: absolute;
      top: 9px;
      left: -50%;
      right: 50%;
      height: 2px;
      background: #e5d9cd;
      z-index: 1;
    }
    .kpp-tracker-step:first-child::before {
      display: none;
    }
    .kpp-tracker-step.is-done::before {
      background: #1a7a28;
    }
    .kpp-tracker-live-info {
      font-size: 11px;
      color: #554439;
      background: #fff;
      border: 1px dashed #d9c8b5;
      padding: 8px 12px;
      border-radius: 4px;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
    }

    /* Order Card Actions */
    .kpp-order-actions-bar {
      display: flex;
      gap: 10px;
      align-items: center;
      padding-top: 14px;
      border-top: 1px solid #f1dfc5;
      flex-wrap: wrap;
    }
    .kpp-invoice-btn {
      background: #4a1720;
      color: #fff;
      border: 0;
      padding: 9px 16px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: .08em;
      border-radius: 4px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background .2s;
    }
    .kpp-invoice-btn:hover {
      background: #712b35;
    }
    .kpp-track-btn {
      background: transparent;
      border: 1px solid #c9b4a1;
      color: #4a1720;
      padding: 8px 14px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: .08em;
      border-radius: 4px;
      cursor: pointer;
    }
    .kpp-track-btn:hover {
      background: #f7eee4;
      border-color: #b78a4d;
    }
    .kpp-wa-support-btn {
      background: #eef7ee;
      border: 1px solid #bce1bc;
      color: #149f62;
      padding: 8px 14px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: .08em;
      border-radius: 4px;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-left: auto;
    }
    .kpp-wa-support-btn:hover {
      background: #149f62;
      color: #fff;
    }

    /* Wishlist tab */
    .kpp-wish-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 14px;
    }
    @media(max-width: 600px) {
      .kpp-wish-grid { grid-template-columns: repeat(2, 1fr); }
    }
    .kpp-wish-card {
      background: #fff;
      border: 1px solid #ebd9c8;
      border-radius: 6px;
      padding: 10px;
      text-align: center;
    }
    .kpp-wish-thumb {
      width: 100%;
      aspect-ratio: 4/5;
      object-fit: cover;
      border-radius: 4px;
      margin-bottom: 8px;
    }
    .kpp-wish-title {
      font-size: 12px;
      font-weight: 600;
      color: #271d18;
      margin-bottom: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .kpp-wish-price {
      font-size: 12px;
      font-weight: 700;
      color: #4a1720;
      margin-bottom: 8px;
    }
    .kpp-wish-buy-btn {
      width: 100%;
      background: #4a1720;
      color: #fff;
      border: 0;
      padding: 8px;
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      border-radius: 3px;
      cursor: pointer;
    }
    .kpp-empty-msg {
      text-align: center;
      padding: 36px 10px;
      color: #8c7664;
      font-size: 13px;
    }

    /* INVOICE MODAL STYLING */
    .kpp-invoice-modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 100000;
      background: rgba(16, 10, 8, 0.85);
      backdrop-filter: blur(8px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      box-sizing: border-box;
    }
    .kpp-invoice-modal-overlay.is-open {
      display: flex !important;
    }
    .kpp-invoice-paper {
      background: #fff;
      width: min(800px, 100%);
      max-height: 92vh;
      overflow-y: auto;
      border-radius: 6px;
      box-shadow: 0 25px 70px rgba(0,0,0,0.5);
      padding: 32px 38px;
      box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #241411;
      position: relative;
    }
    .kpp-invoice-top-controls {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 22px;
      padding-bottom: 14px;
      border-bottom: 1.5px solid #eae0d4;
    }
    .kpp-inv-print-btn {
      background: #4a1720;
      color: #fff;
      border: 0;
      padding: 10px 20px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: .08em;
      text-transform: uppercase;
      border-radius: 4px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .kpp-inv-print-btn:hover {
      background: #712b35;
    }
    .kpp-inv-close-btn {
      background: transparent;
      border: 1px solid #d4c2b0;
      color: #7b6b5e;
      padding: 9px 18px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 4px;
      cursor: pointer;
    }
    .kpp-invoice-sheet {
      border: 1.5px solid #241411;
      padding: 24px;
      background: #fff;
    }
    .kpp-inv-header {
      display: flex;
      justify-content: space-between;
      border-bottom: 2px solid #4a1720;
      padding-bottom: 16px;
      margin-bottom: 18px;
    }
    .kpp-inv-brand-name {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 26px;
      color: #4a1720;
      margin: 0 0 2px;
      letter-spacing: .06em;
    }
    .kpp-inv-subhead {
      font-weight: 700;
      font-size: 13px;
      color: #7d5722;
      text-transform: uppercase;
      letter-spacing: .1em;
      margin-bottom: 6px;
    }
    .kpp-inv-seller-address {
      font-size: 11px;
      line-height: 1.55;
      color: #554439;
    }
    .kpp-inv-tax-title {
      text-align: right;
    }
    .kpp-inv-tax-title h2 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 22px;
      color: #4a1720;
      margin: 0 0 4px;
    }
    .kpp-inv-meta-list {
      font-size: 12px;
      color: #44352b;
      line-height: 1.6;
    }
    .kpp-inv-buyer-section {
      display: flex;
      justify-content: space-between;
      background: #faf7f2;
      border: 1px solid #ebd9c8;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 18px;
      font-size: 12px;
      line-height: 1.6;
    }
    .kpp-inv-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
      font-size: 12px;
    }
    .kpp-inv-table th {
      background: #4a1720;
      color: #fff;
      padding: 9px 12px;
      text-align: left;
      font-weight: 600;
      font-size: 11px;
      letter-spacing: .06em;
      text-transform: uppercase;
    }
    .kpp-inv-table td {
      padding: 11px 12px;
      border-bottom: 1px solid #e7d8c6;
      color: #271d18;
    }
    .kpp-inv-totals-table {
      width: 320px;
      margin-left: auto;
      border-collapse: collapse;
      font-size: 12px;
      margin-bottom: 20px;
    }
    .kpp-inv-totals-table td {
      padding: 5px 8px;
    }
    .kpp-inv-grand-total {
      border-top: 2px solid #4a1720;
      border-bottom: 2px solid #4a1720;
      font-size: 14px;
      font-weight: 700;
      color: #4a1720;
    }
    .kpp-inv-footer-seals {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-top: 14px;
      border-top: 1px solid #ebd9c8;
      font-size: 11px;
      color: #6d5b4e;
    }
    .kpp-inv-seal-box {
      border: 1.5px dashed #b78a4d;
      padding: 8px 14px;
      border-radius: 4px;
      background: #fdfaf6;
      max-width: 360px;
      font-size: 10.5px;
      line-height: 1.5;
    }
    .kpp-inv-signature {
      text-align: center;
      width: 180px;
    }
    .kpp-inv-sig-line {
      border-bottom: 1px solid #271d18;
      margin-bottom: 6px;
      height: 32px;
    }

    /* Clean Mobile Bottom Sheet & Compact Order Layout */
    @media (max-width: 600px) {
      .kpp-account-overlay {
        align-items: flex-end;
        padding: 0;
      }
      .kpp-account-card {
        border-radius: 18px 18px 0 0;
        width: 100%;
        max-height: 94dvh;
        padding: 20px 16px 28px;
        box-shadow: 0 -10px 40px rgba(0,0,0,0.45);
      }
      .kpp-acct-nav-tabs {
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 4px;
      }
      .kpp-acct-tab-btn {
        padding: 10px 12px;
        font-size: 11px;
        white-space: nowrap;
      }
      .kpp-order-item-head {
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
      }
      .kpp-order-body {
        flex-direction: column;
      }
      .kpp-order-thumb {
        width: 100% !important;
        height: 180px !important;
      }
      .kpp-order-actions-bar {
        flex-direction: column;
      }
      .kpp-order-actions-bar button,
      .kpp-order-actions-bar a {
        width: 100%;
        text-align: center;
        justify-content: center;
      }
      .kpp-form-row {
        grid-template-columns: 1fr;
      }
      .kpp-invoice-paper {
        padding: 18px 14px;
      }
      .kpp-inv-header {
        flex-direction: column;
        gap: 12px;
      }
      .kpp-inv-tax-title {
        text-align: left;
      }
      .kpp-inv-buyer-section {
        flex-direction: column;
        gap: 10px;
      }
      .kpp-inv-buyer-section div:last-child {
        text-align: left;
      }
      .kpp-inv-totals-table {
        width: 100%;
      }
      .kpp-inv-footer-seals {
        flex-direction: column;
        gap: 16px;
        align-items: flex-start;
      }
    }

    /* Print Formatting */
    @media print {
      body * {
        visibility: hidden !important;
      }
      .kpp-invoice-modal-overlay,
      .kpp-invoice-modal-overlay * {
        visibility: visible !important;
      }
      .kpp-invoice-modal-overlay {
        position: absolute !important;
        inset: 0 !important;
        background: transparent !important;
        padding: 0 !important;
      }
      .kpp-invoice-paper {
        box-shadow: none !important;
        border: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        max-height: none !important;
      }
      .kpp-invoice-top-controls {
        display: none !important;
      }
    }
  `;

  function injectStyles() {
    if (document.getElementById('kppAccountStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'kppAccountStyles';
    styleEl.textContent = STYLES;
    document.head.appendChild(styleEl);
  }

  // Get active logged in customer
  function getActiveCustomer() {
    try {
      const data = localStorage.getItem('kpp-active-customer');
      if (!data) return null;
      const parsed = JSON.parse(data);
      if (!parsed.addresses) parsed.addresses = [];
      return parsed;
    } catch (e) {
      return null;
    }
  }

  // Save active customer
  function saveActiveCustomer(customer) {
    if (!customer) {
      localStorage.removeItem('kpp-active-customer');
    } else {
      if (!customer.addresses) customer.addresses = [];
      localStorage.setItem('kpp-active-customer', JSON.stringify(customer));
      if (customer.phone) {
        localStorage.setItem('kpp-customer-' + customer.phone, JSON.stringify(customer));
      }
    }
    renderHeaderState();
  }

  // Header state updater: replaces "Sign in" with Customer's First Name
  function renderHeaderState() {
    const customer = getActiveCustomer();
    document.querySelectorAll('[data-account-link]').forEach(el => {
      const label = el.querySelector('.account-label');
      if (customer && customer.fullName) {
        const firstName = customer.fullName.trim().split(' ')[0];
        if (label) label.textContent = firstName;
        else el.textContent = firstName;
        el.classList.add('is-logged-in');
        el.setAttribute('title', `Signed in as ${customer.fullName} (+91 ${customer.phone})`);
        el.setAttribute('aria-label', `Account of ${customer.fullName}`);
      } else {
        if (label) label.textContent = 'Sign in';
        else el.textContent = 'Sign in';
        el.classList.remove('is-logged-in');
        el.setAttribute('title', 'Sign in to KPP Silks');
        el.setAttribute('aria-label', 'Sign in');
      }
    });
  }

  // Build Modal Markup
  function ensureAccountModal() {
    injectStyles();
    if (document.getElementById('kppAccountModal')) return;

    const modalHtml = `
      <div id="kppAccountModal" class="kpp-account-overlay" aria-hidden="true" role="dialog" aria-modal="true">
        <div class="kpp-account-backdrop" data-close-account></div>
        <div class="kpp-account-card">
          <button class="kpp-account-close" type="button" data-close-account aria-label="Close">&times;</button>
          
          <!-- VIEW 1: SIGN IN / OTP VERIFICATION (Shown when not logged in) -->
          <div id="acctLoginView" style="display:none">
            <div class="kpp-acct-brand-head">
              <span class="kpp-acct-kicker">KPP Silks &middot; Direct Master Weavers</span>
              <h2 id="acctLoginTitle">Sign in with your mobile</h2>
              <p id="acctLoginDesc">Enter your mobile number to view your orders, live handloom tracking, tax invoices, and saved delivery addresses.</p>
            </div>

            <!-- Login Step 1: Mobile Number -->
            <div class="kpp-acct-step is-active" id="acctStepPhone">
              <form id="acctPhoneForm">
                <label style="font-size:12px;font-weight:600;color:#554439">10-Digit Mobile Number
                  <div class="kpp-input-phone-group">
                    <span class="kpp-phone-prefix">+91</span>
                    <input type="tel" id="acctPhoneInput" inputmode="tel" maxlength="10" placeholder="98765 43210" pattern="[0-9]{10}" required autofocus>
                  </div>
                </label>
                <button type="submit" class="kpp-acct-btn" id="acctSendOtpBtn">Send Verification Code &rarr;</button>
                <div id="kppRecaptchaAcct" style="margin-top:8px"></div>
              </form>
            </div>

            <!-- Login Step 2: OTP Verification -->
            <div class="kpp-acct-step" id="acctStepOtp">
              <form id="acctOtpForm">
                <input type="text" id="acctOtpInput" class="kpp-acct-otp-input" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="Enter 6-digit code" required>
                <button type="submit" class="kpp-acct-btn">Verify &amp; Continue &rarr;</button>
                <button type="button" class="kpp-cancel-btn" id="acctResendOtpBtn" style="display:block;margin:12px auto 0;border:0;text-decoration:underline">Send code again</button>
              </form>
            </div>

            <!-- Login Step 3: New Customer Name & Address (No Email Needed!) -->
            <div class="kpp-acct-step" id="acctStepProfile">
              <form id="acctProfileForm">
                <div class="kpp-form-row">
                  <label style="grid-column:1/-1">Full Name *
                    <input type="text" id="acctNewName" required placeholder="e.g. Meenakshi Sundaram" style="width:100%;padding:10px;border:1px solid #c9b4a1;border-radius:4px;margin-top:4px;box-sizing:border-box">
                  </label>
                </div>
                <label style="display:block;margin-top:10px;font-size:11px;font-weight:600;color:#554439">Delivery Address (House / Flat / Street / Landmark) *
                  <input type="text" id="acctNewStreet" required placeholder="e.g. 14, Temple Car Street" style="width:100%;padding:10px;border:1px solid #c9b4a1;border-radius:4px;margin-top:4px;box-sizing:border-box">
                </label>
                <div class="kpp-form-row" style="margin-top:10px">
                  <label>City *
                    <input type="text" id="acctNewCity" required placeholder="e.g. Polur" style="width:100%;padding:10px;border:1px solid #c9b4a1;border-radius:4px;margin-top:4px;box-sizing:border-box">
                  </label>
                  <label>State *
                    <input type="text" id="acctNewState" required placeholder="Tamil Nadu" style="width:100%;padding:10px;border:1px solid #c9b4a1;border-radius:4px;margin-top:4px;box-sizing:border-box">
                  </label>
                </div>
                <div class="kpp-form-row" style="margin-top:10px;margin-bottom:16px">
                  <label>PIN Code *
                    <input type="text" id="acctNewPincode" maxlength="6" required placeholder="606803" style="width:100%;padding:10px;border:1px solid #c9b4a1;border-radius:4px;margin-top:4px;box-sizing:border-box">
                  </label>
                  <label>Address Tag
                    <input type="text" id="acctNewTag" placeholder="e.g. Home" style="width:100%;padding:10px;border:1px solid #c9b4a1;border-radius:4px;margin-top:4px;box-sizing:border-box">
                  </label>
                </div>
                <button type="submit" class="kpp-acct-btn">Complete Sign In &rarr;</button>
              </form>
            </div>

            <div class="kpp-acct-status" id="acctLoginStatus"></div>
          </div>

          <!-- VIEW 2: CUSTOMER DASHBOARD (Shown when logged in) -->
          <div id="acctDashboardView" style="display:none">
            <!-- Head -->
            <div class="kpp-account-head">
              <div class="kpp-account-greet">
                <h2 id="acctGreetName">Welcome!</h2>
                <div class="kpp-account-phone" id="acctPhoneNum">+91 00000 00000</div>
              </div>
              <button type="button" class="kpp-signout-btn" id="btnSignOut">Sign Out</button>
            </div>

            <!-- Tabs -->
            <div class="kpp-account-tabs">
              <button type="button" class="kpp-tab-btn is-active" data-tab="tabOrders">
                My Orders &amp; Tracking <span class="badge" id="acctOrdersCountBadge">0</span>
              </button>
              <button type="button" class="kpp-tab-btn" data-tab="tabAddresses">
                Saved Addresses <span class="badge" id="acctAddrCountBadge">0/10</span>
              </button>
              <button type="button" class="kpp-tab-btn" data-tab="tabWishlist">
                My Wishlist <span class="badge" id="acctWishCountBadge">0</span>
              </button>
            </div>

            <!-- TAB 1: My Orders & Tracking -->
            <div class="kpp-tab-pane is-active" id="tabOrders">
              <div class="kpp-orders-list" id="accountOrdersList"></div>
            </div>

            <!-- TAB 2: Saved Addresses (Limit up to 10 addresses) -->
            <div class="kpp-tab-pane" id="tabAddresses">
              <div class="kpp-address-header">
                <h3>Delivery Addresses</h3>
                <button type="button" class="kpp-add-addr-btn" id="btnOpenAddAddress">
                  + Add New Address
                </button>
              </div>

              <!-- 10-Address Limit Intimation Notice -->
              <div class="kpp-limit-alert" id="addressLimitAlert" style="display:none">
                <div class="kpp-limit-alert-icon">&#9888;</div>
                <div>
                  <strong>Maximum Address Limit Reached (10/10):</strong><br>
                  A single customer can save up to 10 addresses. Please remove any of your existing addresses before adding a new one.
                </div>
              </div>

              <!-- Add / Edit Address Form Box -->
              <div class="kpp-address-form-box" id="addressFormBox" style="display:none">
                <h4 id="addressFormTitle">Add New Delivery Address</h4>
                <form id="addressEditorForm">
                  <input type="hidden" id="editAddressId">
                  <div class="kpp-form-row">
                    <label>Full Name *
                      <input type="text" id="inputAddrName" required placeholder="e.g. Meenakshi Sundaram">
                    </label>
                    <label>Phone Number *
                      <input type="tel" id="inputAddrPhone" maxlength="10" required placeholder="9876543210">
                    </label>
                  </div>
                  <label>Address (House / Flat / Street / Landmark) *
                    <input type="text" id="inputAddrStreet" required placeholder="14, Temple Car Street, Polur">
                  </label>
                  <div class="kpp-form-row">
                    <label>City *
                      <input type="text" id="inputAddrCity" required placeholder="Polur">
                    </label>
                    <label>State *
                      <input type="text" id="inputAddrState" required placeholder="Tamil Nadu">
                    </label>
                  </div>
                  <div class="kpp-form-row">
                    <label>PIN Code *
                      <input type="text" id="inputAddrPincode" maxlength="6" required placeholder="606803">
                    </label>
                    <label>Address Tag (Optional)
                      <input type="text" id="inputAddrTag" placeholder="e.g. Home, Work, Parents">
                    </label>
                  </div>
                  <label style="display:flex;align-items:center;gap:8px;margin-top:6px;cursor:pointer">
                    <input type="checkbox" id="inputAddrDefault" style="width:auto;margin:0">
                    Make this my default delivery address
                  </label>
                  <div class="kpp-form-actions">
                    <button type="submit" class="kpp-save-btn">Save Address</button>
                    <button type="button" class="kpp-cancel-btn" id="btnCancelAddressForm">Cancel</button>
                  </div>
                </form>
              </div>

              <!-- Address Cards Grid -->
              <div class="kpp-address-list" id="addressCardsGrid"></div>
            </div>

            <!-- TAB 3: My Wishlist -->
            <div class="kpp-tab-pane" id="tabWishlist">
              <div class="kpp-wish-grid" id="accountWishlistGrid"></div>
            </div>
          </div>

        </div>
      </div>

      <!-- SEPARATE DYNAMIC TAX INVOICE MODAL -->
      <div id="kppInvoiceModal" class="kpp-invoice-modal-overlay" aria-hidden="true" role="dialog" aria-modal="true">
        <div class="kpp-invoice-paper">
          <div class="kpp-invoice-top-controls">
            <div>
              <span style="font-size:11px;font-weight:700;color:#b78a4d;text-transform:uppercase;letter-spacing:.1em">Official Tax Invoice</span>
              <h3 style="margin:2px 0 0;font-size:16px;color:#4a1720" id="invModalTitle">Invoice Preview</h3>
            </div>
            <div style="display:flex;gap:10px">
              <button type="button" class="kpp-inv-print-btn" id="btnTriggerPrint">
                &#128438; Print / Save as PDF
              </button>
              <button type="button" class="kpp-inv-close-btn" id="btnCloseInvoiceModal">
                &times; Close
              </button>
            </div>
          </div>
          <div id="invoiceSheetRenderContainer"></div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    bindAccountEvents();
  }

  let tempLoginPhone = '';

  function bindAccountEvents() {
    const modal = document.getElementById('kppAccountModal');
    if (!modal) return;

    modal.querySelectorAll('[data-close-account]').forEach(el => {
      el.addEventListener('click', closeAccountModal);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) closeAccountModal();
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
        return `SMS quota or rate limit reached. Fix: Add +91 ${tempLoginPhone} to Firebase Console > Authentication > Sign-in method > Phone > "Phone numbers for testing".`;
      }
      if (code === 'auth/invalid-phone-number') {
        return `Please enter a valid 10-digit mobile number.`;
      }
      if (code === 'auth/captcha-check-failed') {
        return `reCAPTCHA check failed. Please refresh and try again.`;
      }
      return `${msg || code || 'Could not send SMS'}.`;
    }

    function sendFirebaseSms(phoneNumber, onSent, onFail) {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        try {
          if (!window.kppRecaptchaVerifierAcct) {
            window.kppRecaptchaVerifierAcct = new firebase.auth.RecaptchaVerifier('kppRecaptchaAcct', {
              size: 'invisible'
            });
          }
          const e164 = '+91' + phoneNumber;
          firebase.auth().signInWithPhoneNumber(e164, window.kppRecaptchaVerifierAcct)
            .then(confirmationResult => {
              window.kppConfirmationAcct = confirmationResult;
              onSent(true);
            })
            .catch(err => {
              console.warn('Firebase SMS warning:', err);
              if (window.kppRecaptchaVerifierAcct && window.kppRecaptchaVerifierAcct.clear) {
                try { window.kppRecaptchaVerifierAcct.clear(); } catch(e){}
                window.kppRecaptchaVerifierAcct = null;
              }
              onFail(err);
            });
        } catch (e) {
          if (window.kppRecaptchaVerifierAcct && window.kppRecaptchaVerifierAcct.clear) {
            try { window.kppRecaptchaVerifierAcct.clear(); } catch(err){}
            window.kppRecaptchaVerifierAcct = null;
          }
          onFail(e);
        }
      } else {
        onSent(false);
      }
    }

    function verifyFirebaseSms(otp, onSuccess, onFail) {
      if (window.kppConfirmationAcct) {
        window.kppConfirmationAcct.confirm(otp)
          .then(result => onSuccess(result.user))
          .catch(err => onFail(err));
      } else {
        onSuccess({ phoneNumber: tempLoginPhone });
      }
    }

    // -------------------------------------------------------------
    // MSG91 & Carrier SMS Engine via Secure Server Gateway
    // -------------------------------------------------------------
    async function sendKppOtp(phoneNumber, onSent, onFail) {
      if (window.sendKppOtp) {
        try {
          const res = await window.sendKppOtp(phoneNumber);
          if (res && res.success) {
            return onSent(Boolean(res.isRealSms));
          } else {
            return onFail(new Error(res?.error || 'Failed to send OTP'));
          }
        } catch (e) {
          return onFail(e);
        }
      }
      return onFail(new Error('Authentication service unavailable.'));
    }

    async function verifyKppOtp(otp, onSuccess, onFail) {
      const cleanPhone = tempLoginPhone.replace(/\D/g, '').slice(-10);

      if (window.verifyKppOtp) {
        try {
          const res = await window.verifyKppOtp(cleanPhone, otp);
          if (res && res.success) {
            return onSuccess({ phoneNumber: tempLoginPhone, user: res.user });
          } else {
            return onFail(new Error(res?.error || 'Invalid verification code'));
          }
        } catch (e) {
          return onFail(e);
        }
      }
      return onFail(new Error('Verification service unavailable.'));
    }

    // Login Form Step 1: Submit Phone
    document.getElementById('acctPhoneForm').onsubmit = (e) => {
      e.preventDefault();
      const phone = document.getElementById('acctPhoneInput').value.trim().replace(/\D/g, '');
      if (phone.length !== 10) {
        document.getElementById('acctLoginStatus').textContent = 'Please enter a valid 10-digit mobile number.';
        return;
      }
      tempLoginPhone = phone;
      const statusEl = document.getElementById('acctLoginStatus');
      const submitBtn = document.getElementById('acctSendOtpBtn');
      if (submitBtn) submitBtn.disabled = true;
      statusEl.textContent = `Connecting to carrier and sending SMS code to +91 ${tempLoginPhone}...`;

      sendKppOtp(phone, (realSmsSent) => {
        if (submitBtn) submitBtn.disabled = false;
        document.getElementById('acctLoginTitle').textContent = 'Verify your mobile';
        document.getElementById('acctLoginDesc').textContent = `Enter the 6-digit SMS verification code sent to +91 ${tempLoginPhone}.`;
        document.getElementById('acctOtpInput').value = '';
        showLoginStep('acctStepOtp');
        statusEl.textContent = realSmsSent ? 'SMS sent to your mobile phone! Check your messages.' : 'Verification code dispatched.';
        setTimeout(() => document.getElementById('acctOtpInput')?.focus(), 80);
      }, (err) => {
        if (submitBtn) submitBtn.disabled = false;
        statusEl.textContent = err.message || 'Unable to send SMS. Please try again in a few moments.';
      });
    };

    // Login Form Step 2: Submit OTP
    document.getElementById('acctOtpForm').onsubmit = (e) => {
      e.preventDefault();
      const otp = document.getElementById('acctOtpInput').value.trim();
      if (otp.length !== 6) {
        document.getElementById('acctLoginStatus').textContent = 'Please enter a valid 6-digit verification code.';
        return;
      }
      const statusEl = document.getElementById('acctLoginStatus');
      statusEl.textContent = 'Verifying code...';

      verifyKppOtp(otp, (result) => {
        // Check existing customer
        let existing = result?.user || null;
        if (!existing) {
          try {
            existing = JSON.parse(localStorage.getItem('kpp-customer-' + tempLoginPhone) || 'null');
          } catch (err) {}
        }

        if (existing && existing.fullName && existing.fullName !== 'Valued Patron') {
          saveActiveCustomer(existing);
          switchToDashboard();
          if (window.toast) window.toast(`Welcome back, ${existing.fullName}!`);
        } else {
          document.getElementById('acctLoginTitle').textContent = 'Welcome to KPP Silks';
          document.getElementById('acctLoginDesc').textContent = 'Please enter your name and primary delivery address.';
          showLoginStep('acctStepProfile');
          statusEl.textContent = '';
        }
      }, (err) => {
        statusEl.textContent = err.message || 'Incorrect verification code. Please check your SMS and try again.';
      });
    };

    // Resend OTP
    document.getElementById('acctResendOtpBtn').onclick = () => {
      document.getElementById('acctLoginStatus').textContent = 'Resending SMS to +91 ' + tempLoginPhone + '...';
      sendKppOtp(tempLoginPhone, (sent) => {
        document.getElementById('acctLoginStatus').textContent = 'New SMS sent to +91 ' + tempLoginPhone;
      }, (err) => {
        document.getElementById('acctLoginStatus').textContent = err.message || 'Unable to resend SMS right now.';
      });
    };

    // Login Form Step 3: Complete New Profile
    document.getElementById('acctProfileForm').onsubmit = (e) => {
      e.preventDefault();
      const fullName = document.getElementById('acctNewName').value.trim();
      const street = document.getElementById('acctNewStreet').value.trim();
      const city = document.getElementById('acctNewCity').value.trim();
      const state = document.getElementById('acctNewState').value.trim();
      const pincode = document.getElementById('acctNewPincode').value.trim();
      const tag = document.getElementById('acctNewTag').value.trim() || 'Home';

      const initialAddress = {
        id: `addr-${Date.now()}`,
        fullName: fullName,
        phone: tempLoginPhone,
        address: street,
        city: city,
        state: state,
        pincode: pincode,
        tag: tag,
        isDefault: true
      };

      const newCustomer = {
        phone: tempLoginPhone,
        fullName: fullName,
        addresses: [initialAddress]
      };

      saveActiveCustomer(newCustomer);
      switchToDashboard();
      if (window.toast) window.toast(`Welcome to KPP Silks, ${fullName}!`);
    };

    // Tab switching in Dashboard
    modal.querySelectorAll('.kpp-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        modal.querySelectorAll('.kpp-tab-btn').forEach(b => b.classList.remove('is-active'));
        modal.querySelectorAll('.kpp-tab-pane').forEach(p => p.classList.remove('is-active'));
        btn.classList.add('is-active');
        const target = btn.dataset.tab;
        document.getElementById(target)?.classList.add('is-active');
      });
    });

    // Sign Out
    document.getElementById('btnSignOut').onclick = () => {
      saveActiveCustomer(null);
      closeAccountModal();
      if (window.toast) window.toast('You have signed out.');
    };

    // Open Add Address form (Check 10-address limit!)
    document.getElementById('btnOpenAddAddress').onclick = () => {
      const customer = getActiveCustomer();
      if (!customer) return;
      if (customer.addresses.length >= 10) {
        document.getElementById('addressLimitAlert').style.display = 'flex';
        return;
      }
      document.getElementById('addressFormTitle').textContent = 'Add New Delivery Address';
      document.getElementById('editAddressId').value = '';
      document.getElementById('addressEditorForm').reset();
      document.getElementById('inputAddrName').value = customer.fullName || '';
      document.getElementById('inputAddrPhone').value = customer.phone || '';
      document.getElementById('addressFormBox').style.display = 'block';
    };

    document.getElementById('btnCancelAddressForm').onclick = () => {
      document.getElementById('addressFormBox').style.display = 'none';
    };

    // Submit Address Form
    document.getElementById('addressEditorForm').onsubmit = (e) => {
      e.preventDefault();
      const customer = getActiveCustomer();
      if (!customer) return;

      const editId = document.getElementById('editAddressId').value;
      const isDefault = document.getElementById('inputAddrDefault').checked;

      const addressData = {
        id: editId || `addr-${Date.now()}`,
        fullName: document.getElementById('inputAddrName').value.trim(),
        phone: document.getElementById('inputAddrPhone').value.trim(),
        address: document.getElementById('inputAddrStreet').value.trim(),
        city: document.getElementById('inputAddrCity').value.trim(),
        state: document.getElementById('inputAddrState').value.trim(),
        pincode: document.getElementById('inputAddrPincode').value.trim(),
        tag: document.getElementById('inputAddrTag').value.trim() || 'Address',
        isDefault: isDefault
      };

      if (!editId) {
        // ENFORCE HARD LIMIT OF 10 ADDRESSES
        if (customer.addresses.length >= 10) {
          alert('You have reached the maximum limit of 10 saved addresses. Please remove any of your existing addresses before adding a new one.');
          return;
        }
        if (isDefault || customer.addresses.length === 0) {
          customer.addresses.forEach(a => a.isDefault = false);
          addressData.isDefault = true;
        }
        customer.addresses.push(addressData);
      } else {
        // Update existing address
        const idx = customer.addresses.findIndex(a => a.id === editId);
        if (idx !== -1) {
          if (isDefault) customer.addresses.forEach(a => a.isDefault = false);
          customer.addresses[idx] = addressData;
        }
      }

      saveActiveCustomer(customer);
      document.getElementById('addressFormBox').style.display = 'none';
      renderAccountModalContent();
      if (window.toast) window.toast('Delivery address saved successfully!');
    };

    // Invoice Modal Controls
    const invModal = document.getElementById('kppInvoiceModal');
    document.getElementById('btnCloseInvoiceModal').onclick = () => {
      invModal.classList.remove('is-open');
    };
    document.getElementById('btnTriggerPrint').onclick = () => {
      window.print();
    };
  }

  function showLoginStep(stepId) {
    document.querySelectorAll('.kpp-acct-step').forEach(step => {
      step.classList.toggle('is-active', step.id === stepId);
    });
  }

  function switchToDashboard() {
    document.getElementById('acctLoginView').style.display = 'none';
    document.getElementById('acctDashboardView').style.display = 'block';
    renderAccountModalContent();
  }

  // Order history is populated strictly from real placed customer orders.

  // Generate Automatic Tax Invoice
  function generateInvoiceHtml(order) {
    const item = (order.items && order.items[0]) || { name: 'Pure Silk Saree', price: order.total, sku: 'KPP-SLK-001' };
    const total = order.total || item.price || 0;
    // 5% GST calculation for pure silk handlooms
    const basePrice = Math.round(total / 1.05);
    const taxAmount = total - basePrice;
    const cgst = (taxAmount / 2).toFixed(2);
    const sgst = (taxAmount / 2).toFixed(2);

    const invDate = order.placed_at ? new Date(order.placed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-IN');
    const invNo = `INV-KPP-${order.order_number.replace(/\D/g, '').slice(-6)}`;
    const cust = order.customer || {};

    return `
      <div class="kpp-invoice-sheet">
        <!-- Header -->
        <div class="kpp-inv-header">
          <div>
            <h1 class="kpp-inv-brand-name">KPP SILKS</h1>
            <div class="kpp-inv-subhead">K.P. Paramathman &amp; Brothers &middot; Direct Master Weavers</div>
            <div class="kpp-inv-seller-address">
              #97, Gangaiyamman Koil Street, KILPATTU - 606 807<br>
              Polur Taluk (Via) Arani, Tiruvannamalai District, Tamil Nadu, India.<br>
              <strong>GSTIN:</strong> 33BMXPP5419A1ZX &nbsp;|&nbsp; <strong>Phone:</strong> +91 8778725741<br>
              <strong>Silk Mark Reg:</strong> SM/TN/2026/0841 &middot; Traditional Wooden Pit Looms
            </div>
          </div>
          <div class="kpp-inv-tax-title">
            <h2>TAX INVOICE</h2>
            <div class="kpp-inv-meta-list">
              <strong>Invoice No:</strong> ${invNo}<br>
              <strong>Invoice Date:</strong> ${invDate}<br>
              <strong>Order ID:</strong> ${order.order_number}<br>
              <strong>Payment Mode:</strong> ${(order.payment_mode || 'COD').toUpperCase()}
            </div>
          </div>
        </div>

        <!-- Buyer Consignee Box -->
        <div class="kpp-inv-buyer-section">
          <div>
            <strong style="color:#4a1720;text-transform:uppercase;font-size:11px;letter-spacing:.08em">Billed &amp; Delivered To:</strong><br>
            <strong style="font-size:14px;color:#271d18">${cust.fullName || 'Valued Customer'}</strong><br>
            ${cust.address || 'Delivery Address'}<br>
            ${cust.city || 'Polur'}, ${cust.state || 'Tamil Nadu'} - ${cust.pincode || '606803'}<br>
            <strong>Contact Mobile:</strong> +91 ${cust.phone || '00000 00000'}
          </div>
          <div style="text-align:right">
            <strong>Place of Supply:</strong> ${cust.state || 'Tamil Nadu'} (Code: 33)<br>
            <strong>Dispatch Loom:</strong> Kilpattu Master Handloom Facility<br>
            <strong>Courier Partner:</strong> ${order.tracking?.courier || 'Blue Dart Express'}<br>
            <strong>AWB Consignment:</strong> ${order.tracking?.awb || 'KPP-BD-893201'}
          </div>
        </div>

        <!-- Itemized Table -->
        <table class="kpp-inv-table">
          <thead>
            <tr>
              <th style="width:40px;text-align:center">#</th>
              <th>Description of Handloom Goods</th>
              <th style="width:70px;text-align:center">HSN</th>
              <th style="width:50px;text-align:center">Qty</th>
              <th style="width:100px;text-align:right">Rate (₹)</th>
              <th style="width:100px;text-align:right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="text-align:center">1</td>
              <td>
                <strong>${item.name}</strong><br>
                <small style="color:#776455">Pure Natural Silk Handloom &middot; SKU: ${item.sku || 'KPP-SLK-001'} &middot; Silk Mark Certified</small>
              </td>
              <td style="text-align:center">5007</td>
              <td style="text-align:center">1</td>
              <td style="text-align:right">₹${basePrice.toLocaleString('en-IN')}</td>
              <td style="text-align:right">₹${basePrice.toLocaleString('en-IN')}</td>
            </tr>
          </tbody>
        </table>

        <!-- Totals & Taxes Breakdown -->
        <table class="kpp-inv-totals-table">
          <tr>
            <td>Taxable Subtotal:</td>
            <td style="text-align:right;font-weight:600">₹${basePrice.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td>CGST (2.5%):</td>
            <td style="text-align:right">₹${cgst}</td>
          </tr>
          <tr>
            <td>SGST (2.5%):</td>
            <td style="text-align:right">₹${sgst}</td>
          </tr>
          <tr>
            <td>Express Handloom Shipping:</td>
            <td style="text-align:right;color:#1a7a28;font-weight:600">FREE</td>
          </tr>
          <tr class="kpp-inv-grand-total">
            <td style="padding-top:8px;padding-bottom:8px">Total Amount Payable:</td>
            <td style="text-align:right;padding-top:8px;padding-bottom:8px">₹${total.toLocaleString('en-IN')}</td>
          </tr>
        </table>

        <!-- Authenticity Seals & Signature -->
        <div class="kpp-inv-footer-seals">
          <div class="kpp-inv-seal-box">
            <strong style="color:#7d5722">&#10003; 100% SILK MARK CERTIFIED AUTHENTICITY</strong><br>
            Certified pure natural mulberry silk woven on wooden pit looms with tested gold/silver zari. Direct manufacturer zero-defect guarantee.
          </div>
          <div class="kpp-inv-signature">
            <div class="kpp-inv-sig-line"></div>
            <strong>K.P. PARAMATHMAN</strong><br>
            <small style="color:#7b6b5e">Master Weaver &middot; Authorised Signatory</small>
          </div>
        </div>
      </div>
    `;
  }

  function downloadInvoicePdf(order) {
    if (!order) return;
    const invHtml = generateInvoiceHtml(order);
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>KPP Silks - Tax Invoice ${order.order_number}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #241411; margin: 0; padding: 24px; background: #faf8f5; }
    .kpp-invoice-sheet { max-width: 820px; margin: 0 auto; border: 1.5px solid #241411; padding: 28px; background: #fff; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
    .kpp-inv-header { display: flex; justify-content: space-between; border-bottom: 2px solid #4a1720; padding-bottom: 16px; margin-bottom: 18px; }
    .kpp-inv-brand-name { font-family: Georgia, serif; font-size: 26px; color: #4a1720; margin: 0 0 2px; letter-spacing: .06em; }
    .kpp-inv-subhead { font-weight: 700; font-size: 13px; color: #7d5722; text-transform: uppercase; letter-spacing: .1em; margin-bottom: 6px; }
    .kpp-inv-seller-address { font-size: 11px; line-height: 1.55; color: #554439; }
    .kpp-inv-tax-title { text-align: right; }
    .kpp-inv-tax-title h2 { font-family: Georgia, serif; font-size: 22px; color: #4a1720; margin: 0 0 4px; }
    .kpp-inv-meta-list { font-size: 12px; color: #44352b; line-height: 1.6; }
    .kpp-inv-buyer-section { display: flex; justify-content: space-between; background: #faf7f2; border: 1px solid #ebd9c8; padding: 12px 16px; border-radius: 4px; margin-bottom: 18px; font-size: 12px; line-height: 1.6; }
    .kpp-inv-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; }
    .kpp-inv-table th { background: #4a1720; color: #fff; padding: 8px 10px; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; border: 1px solid #4a1720; }
    .kpp-inv-table td { padding: 10px; border: 1px solid #e0d1c1; vertical-align: top; }
    .kpp-inv-totals-table { width: 320px; margin-left: auto; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
    .kpp-inv-totals-table td { padding: 5px 8px; border-bottom: 1px solid #f0e4d7; }
    .kpp-inv-grand-total { font-size: 14px; font-weight: 700; color: #4a1720; background: #faf5ee; border-top: 2px solid #4a1720; border-bottom: 2px solid #4a1720 !important; }
    .kpp-inv-footer-seals { display: flex; justify-content: space-between; align-items: flex-end; padding-top: 16px; border-top: 1.5px dashed #cbb6a3; margin-top: 16px; }
    .kpp-inv-seal-box { font-size: 11px; color: #5c4a3e; max-width: 440px; line-height: 1.5; }
    .kpp-inv-signature { text-align: center; }
    .kpp-inv-sig-line { width: 150px; border-top: 1px solid #44352b; margin-bottom: 6px; }
    .no-print-bar { max-width: 820px; margin: 0 auto 16px; display: flex; justify-content: space-between; align-items: center; background: #fff; border: 1px solid #ebd9c8; border-radius: 6px; padding: 10px 16px; }
    .print-btn { background: #4a1720; color: #fff; border: 0; padding: 8px 18px; border-radius: 4px; font-weight: 700; font-size: 12px; cursor: pointer; text-transform: uppercase; letter-spacing: .08em; }
    @media print {
      body { padding: 0; background: none; }
      .kpp-invoice-sheet { border: 1px solid #000; box-shadow: none; margin: 0; width: 100%; max-width: 100%; }
      .no-print-bar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <strong style="color:#4a1720;font-size:13px">&#10003; KPP Silks Tax Invoice &middot; ${order.order_number}</strong>
    <button class="print-btn" onclick="window.print()">&#128424; Print / Save as PDF</button>
  </div>
  ${invHtml}
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => { window.print(); }, 400);
    });
  <\/script>
</body>
</html>`;

    // 1. Instant Download File
    try {
      const blob = new Blob([fullHtml], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `KPP-Silks-Tax-Invoice-${order.order_number}.html`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1200);
    } catch (e) {
      console.warn('Download error:', e);
    }

    // 2. Open printable view that auto-triggers Save as PDF
    try {
      const printWin = window.open('', '_blank');
      if (printWin) {
        printWin.document.open();
        printWin.document.write(fullHtml);
        printWin.document.close();
      }
    } catch (e) {}
  }

  function openInvoiceModal(order) {
    ensureAccountModal();
    const invModal = document.getElementById('kppInvoiceModal');
    if (!invModal) return;
    document.getElementById('invModalTitle').textContent = `Tax Invoice &middot; ${order.order_number}`;
    document.getElementById('invoiceSheetRenderContainer').innerHTML = generateInvoiceHtml(order);
    invModal.classList.add('is-open');
  }

  function renderAccountModalContent() {
    const customer = getActiveCustomer();
    if (!customer) return;

    // Greeting info
    document.getElementById('acctGreetName').textContent = `Welcome, ${customer.fullName}!`;
    document.getElementById('acctPhoneNum').textContent = `+91 ${customer.phone}`;

    // 1. Saved Addresses Tab
    const addrCount = customer.addresses.length;
    document.getElementById('acctAddrCountBadge').textContent = `${addrCount}/10`;

    // Strict 10-address limit check and intimation alert
    const limitAlert = document.getElementById('addressLimitAlert');
    const addBtn = document.getElementById('btnOpenAddAddress');
    if (addrCount >= 10) {
      limitAlert.style.display = 'flex';
      addBtn.disabled = true;
      addBtn.title = 'Maximum limit of 10 addresses reached';
    } else {
      limitAlert.style.display = 'none';
      addBtn.disabled = false;
      addBtn.title = '';
    }

    const cardsGrid = document.getElementById('addressCardsGrid');
    if (customer.addresses.length === 0) {
      cardsGrid.innerHTML = `
        <div class="kpp-empty-msg" style="grid-column:1/-1">
          No addresses saved yet. Click "+ Add New Address" above.
        </div>
      `;
    } else {
      cardsGrid.innerHTML = customer.addresses.map(a => `
        <div class="kpp-addr-card ${a.isDefault ? 'is-default' : ''}">
          <div>
            <div class="kpp-addr-top">
              <span class="kpp-addr-name">${a.fullName} ${a.tag ? `(${a.tag})` : ''}</span>
              ${a.isDefault ? '<span class="kpp-default-badge">Default</span>' : ''}
            </div>
            <div class="kpp-addr-text">
              ${a.address},<br>${a.city}, ${a.state} - ${a.pincode}
            </div>
            <div class="kpp-addr-phone">Phone: +91 ${a.phone}</div>
          </div>
          <div class="kpp-addr-actions">
            <button type="button" class="kpp-addr-edit" data-edit-addr="${a.id}">Edit</button>
            <button type="button" class="kpp-addr-delete" data-del-addr="${a.id}">Remove</button>
            ${!a.isDefault ? `<button type="button" class="kpp-addr-set-default" data-def-addr="${a.id}">Set as Default</button>` : ''}
          </div>
        </div>
      `).join('');

      // Wire edit / delete / default
      cardsGrid.querySelectorAll('[data-edit-addr]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.editAddr;
          const found = customer.addresses.find(a => a.id === id);
          if (!found) return;
          document.getElementById('addressFormTitle').textContent = 'Edit Delivery Address';
          document.getElementById('editAddressId').value = found.id;
          document.getElementById('inputAddrName').value = found.fullName;
          document.getElementById('inputAddrPhone').value = found.phone;
          document.getElementById('inputAddrStreet').value = found.address;
          document.getElementById('inputAddrCity').value = found.city;
          document.getElementById('inputAddrState').value = found.state;
          document.getElementById('inputAddrPincode').value = found.pincode;
          document.getElementById('inputAddrTag').value = found.tag || '';
          document.getElementById('inputAddrDefault').checked = !!found.isDefault;
          document.getElementById('addressFormBox').style.display = 'block';
        };
      });

      cardsGrid.querySelectorAll('[data-del-addr]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.delAddr;
          if (confirm('Are you sure you want to remove this delivery address?')) {
            customer.addresses = customer.addresses.filter(a => a.id !== id);
            if (customer.addresses.length > 0 && !customer.addresses.some(a => a.isDefault)) {
              customer.addresses[0].isDefault = true;
            }
            saveActiveCustomer(customer);
            renderAccountModalContent();
            if (window.toast) window.toast('Address removed.');
          }
        };
      });

      cardsGrid.querySelectorAll('[data-def-addr]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.defAddr;
          customer.addresses.forEach(a => a.isDefault = (a.id === id));
          saveActiveCustomer(customer);
          renderAccountModalContent();
          if (window.toast) window.toast('Default delivery address updated.');
        };
      });
    }

    // 2. Orders Tab & Full Tracking + Invoice Generator
    let allOrders = [];
    try {
      allOrders = JSON.parse(localStorage.getItem('kpp-placed-orders') || '[]');
    } catch (e) {}

    const myOrders = allOrders.filter(o => !o.customer || o.customer.phone === customer.phone || !o.customer.phone);
    document.getElementById('acctOrdersCountBadge').textContent = myOrders.length;
    const ordersList = document.getElementById('accountOrdersList');
    if (myOrders.length === 0) {
      ordersList.innerHTML = `<div class="kpp-empty-msg">No orders placed yet. Choose from our pure handloom collections!</div>`;
    } else {
      ordersList.innerHTML = myOrders.map((ord, idx) => {
        const item = (ord.items && ord.items[0]) || { name: 'Pure Silk Saree', price: ord.total, sku: 'KPP-SLK-001' };
        const liveList = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
        const prod = liveList.find(p => p.id === item.id) || {};
        const thumb = prod.image || 'assets/edit-one-model.png';
        const dateStr = ord.placed_at ? new Date(ord.placed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recent';
        const waMsg = encodeURIComponent(`Hello KPP Silks, checking tracking update for my Order ${ord.order_number}`);

        const tracking = ord.tracking || {
          courier: 'Blue Dart Express',
          awb: 'KPP-BD-893201',
          status_step: 4,
          status_label: 'Dispatched & In Transit',
          current_hub: 'Arani Master Weavers Dispatch Hub',
          estimated_delivery: 'In 2-3 Business Days'
        };

        const cust = ord.customer || customer;

        return `
          <div class="kpp-order-item" data-order-idx="${idx}">
            <div class="kpp-order-item-head">
              <div class="kpp-order-id-group">
                <span class="kpp-order-id">${ord.order_number}</span>
                <span class="kpp-order-date">Placed on ${dateStr}</span>
              </div>
              <span class="kpp-order-status-badge">&#10003; ${tracking.status_label || 'Handloom Dispatched'}</span>
            </div>

            <!-- Body Details -->
            <div class="kpp-order-body">
              <img class="kpp-order-thumb" src="${thumb}" alt="${item.name}">
              <div class="kpp-order-details">
                <span class="kpp-order-cat-tag">${prod.collection || 'Pure Silk'} &middot; ${prod.category || 'Handloom'}</span>
                <div class="kpp-order-title">${item.name}</div>
                <div class="kpp-order-price-row">
                  <span class="kpp-order-price">${window.KPP_FORMAT_PRICE ? window.KPP_FORMAT_PRICE(ord.total) : `₹${ord.total}`}</span>
                  <span class="kpp-order-tax-note">(5% Silk Handloom GST Included)</span>
                </div>
                <small style="color:#786657;display:block">Payment: <strong>${(ord.payment_mode || 'cod').toUpperCase()}</strong> &middot; SKU: ${item.sku || 'KPP-SLK-001'}</small>
                
                <div class="kpp-order-addr-preview">
                  <strong>Delivery To:</strong> ${cust.fullName || customer.fullName} (+91 ${cust.phone || customer.phone})<br>
                  ${cust.address || 'Address'}, ${cust.city || 'Polur'}, ${cust.state || 'Tamil Nadu'} - ${cust.pincode || '606803'}
                </div>
              </div>
            </div>

            <!-- Visual 5-Stage Tracking Timeline -->
            <div class="kpp-tracker-box">
              <div class="kpp-tracker-title">
                <span>&#128666; Live Handloom Tracking Status</span>
                <span style="color:#b78a4d">Courier: <strong>${tracking.courier}</strong> (AWB: <strong>${tracking.awb}</strong>)</span>
              </div>

              <div class="kpp-tracker-steps">
                <div class="kpp-tracker-step ${tracking.status_step >= 1 ? 'is-done' : ''}">
                  <div class="kpp-step-dot">&#10003;</div>
                  Order Placed
                </div>
                <div class="kpp-tracker-step ${tracking.status_step >= 2 ? 'is-done' : ''}">
                  <div class="kpp-step-dot">&#10003;</div>
                  Loom Weaving
                </div>
                <div class="kpp-tracker-step ${tracking.status_step >= 3 ? 'is-done' : ''}">
                  <div class="kpp-step-dot">&#10003;</div>
                  Silk Mark Sealed
                </div>
                <div class="kpp-tracker-step ${tracking.status_step >= 4 ? 'is-done' : (tracking.status_step === 3 ? 'is-current' : '')}">
                  <div class="kpp-step-dot">&#10003;</div>
                  Dispatched
                </div>
                <div class="kpp-tracker-step ${tracking.status_step >= 5 ? 'is-done' : (tracking.status_step === 4 ? 'is-current' : '')}">
                  <div class="kpp-step-dot">5</div>
                  Delivery
                </div>
              </div>

              <div class="kpp-tracker-live-info">
                <span><strong>Status:</strong> ${tracking.current_hub || 'In Transit'}</span>
                <span><strong>Estimated Delivery:</strong> ${tracking.estimated_delivery || 'Within 2-3 Days'}</span>
              </div>
            </div>

            <!-- Actions Bar: Auto Invoice + Track + WhatsApp Support -->
            <div class="kpp-order-actions-bar">
              <button type="button" class="kpp-invoice-btn" data-btn-inv="${ord.order_number}">
                &#128196; Download Tax Invoice (PDF)
              </button>
              <button type="button" class="kpp-track-btn" data-btn-track="${ord.order_number}">
                &#128666; Track Consignment
              </button>
              <a class="kpp-wa-support-btn" href="https://wa.me/918778725741?text=${waMsg}" target="_blank" rel="noopener">
                WhatsApp Support &rarr;
              </a>
            </div>
          </div>
        `;
      }).join('');

      // Wire Invoice Download & Live Tracking buttons
      ordersList.querySelectorAll('[data-btn-inv]').forEach(btn => {
        btn.onclick = () => {
          const ordNum = btn.dataset.btnInv;
          const targetOrd = myOrders.find(o => o.order_number === ordNum);
          if (targetOrd) {
            downloadInvoicePdf(targetOrd);
            btn.innerHTML = '&#10004; Invoice Downloaded';
            btn.style.background = '#1a7a28';
            btn.style.color = '#fff';
            if (window.toast) window.toast(`Tax Invoice downloaded for ${targetOrd.order_number}`);
          }
        };
      });

      ordersList.querySelectorAll('[data-btn-track]').forEach(btn => {
        btn.onclick = () => {
          const ordNum = btn.dataset.btnTrack;
          const targetOrd = myOrders.find(o => o.order_number === ordNum);
          if (targetOrd) {
            const tr = targetOrd.tracking || {};
            alert(`KPP SILKS LIVE COURIER TRACKING:\n\nOrder: ${targetOrd.order_number}\nCarrier: ${tr.courier || 'Blue Dart Express'}\nAWB Number: ${tr.awb || 'KPP-BD-893201'}\nStatus: ${tr.status_label || 'Handloom Dispatched'}\nLocation: ${tr.current_hub || 'In Transit from Master Loom'}\nEstimated Arrival: ${tr.estimated_delivery || '2-3 Business Days'}\n\nOur direct weavers pack every saree in heirloom keepsakes!`);
          }
        };
      });
    }

    // 3. Wishlist Tab
    const wishIds = window.KPP_STORE ? window.KPP_STORE.wishlist() : [];
    document.getElementById('acctWishCountBadge').textContent = wishIds.length;
    const wishGrid = document.getElementById('accountWishlistGrid');
    const allLive = window.KPP_GET_PRODUCTS ? window.KPP_GET_PRODUCTS() : (window.KPP_PRODUCTS || []);
    const wishProducts = allLive.filter(p => wishIds.includes(p.id));
    if (wishProducts.length === 0) {
      wishGrid.innerHTML = `<div class="kpp-empty-msg" style="grid-column:1/-1">Your wishlist is empty. Tap the heart on any saree to save it here!</div>`;
    } else {
      wishGrid.innerHTML = wishProducts.map(p => `
        <div class="kpp-wish-card">
          <img class="kpp-wish-thumb" src="${p.image}" alt="${p.name}">
          <div class="kpp-wish-title">${p.name}</div>
          <div class="kpp-wish-price">${window.KPP_PRICE_HTML ? window.KPP_PRICE_HTML(p) : (window.KPP_FORMAT_PRICE ? window.KPP_FORMAT_PRICE(p.price) : `₹${p.price}`)}</div>
          <button type="button" class="kpp-wish-buy-btn" onclick="window.openKPPBuyNow && window.openKPPBuyNow('${p.id}')">Buy Now</button>
        </div>
      `).join('');
    }
  }

  function openAccountModal() {
    ensureAccountModal();
    const customer = getActiveCustomer();
    const loginView = document.getElementById('acctLoginView');
    const dashView = document.getElementById('acctDashboardView');

    if (!customer || !customer.phone) {
      if (loginView) loginView.style.display = 'block';
      if (dashView) dashView.style.display = 'none';
      document.getElementById('acctLoginTitle').textContent = 'Sign in with your mobile';
      document.getElementById('acctLoginDesc').textContent = 'Enter your mobile number to view your orders, live handloom tracking, tax invoices, and saved delivery addresses.';
      document.getElementById('acctLoginStatus').textContent = '';
      showLoginStep('acctStepPhone');
      setTimeout(() => document.getElementById('acctPhoneInput')?.focus(), 80);
    } else {
      if (loginView) loginView.style.display = 'none';
      if (dashView) dashView.style.display = 'block';
      renderAccountModalContent();
    }

    const modal = document.getElementById('kppAccountModal');
    if (!modal) return;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeAccountModal() {
    const modal = document.getElementById('kppAccountModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  // Expose Globally (preserve kpp-auth.js methods like setActive/clear/fetchProfile/updateProfile)
  window.KPPCustomer = Object.assign(window.KPPCustomer || {}, {
    getActive: getActiveCustomer,
    saveActive: saveActiveCustomer,
    openModal: openAccountModal,
    closeModal: closeAccountModal,
    renderHeader: renderHeaderState,
    openInvoice: openInvoiceModal,
    downloadInvoice: downloadInvoicePdf,
    generateInvoiceHtml: generateInvoiceHtml
  });

  // Intercept click on [data-account-link] -> navigate to account.html (Pothys-style dedicated account workspace)
  document.addEventListener('click', e => {
    const link = e.target.closest('[data-account-link]');
    if (link) {
      e.preventDefault();
      if (!location.pathname.endsWith('account.html')) {
        window.location.href = 'account.html';
      }
    }
  });

  // Sync across tabs
  window.addEventListener('storage', e => {
    if (e.key === 'kpp-active-customer') {
      renderHeaderState();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderHeaderState);
  } else {
    renderHeaderState();
  }
})();
