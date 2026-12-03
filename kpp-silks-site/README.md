# KPP Silks - Master Architecture & Deployment Guide

This repository contains the complete master handloom storefront, AI drape fitting room, secure phone authentication gateway, and customer order management system for KPP Silks.

---

## 1. Core Architecture & End-to-End User Flow

### A. Quick Checkout & Buy Now Journey
1. **Guest Patron Clicks "Buy Now" on Any Saree:**
   - Triggers the elegant **Quick Checkout** modal popup (`buy-now-modal.js`).
   - Saree summary is displayed with thumbnail, pure handloom category, title, and price.
   - **Step 1:** Patron enters their 10-digit Indian mobile number (+91).
   - Server dispatches authentic 6-digit OTP via MSG91 DLT gateway (`/api/send-otp`).
   - **Step 2:** Patron enters the 6-digit verification code into compact, centered input cells (strictly confined to prevent any horizontal overflow or side-scrolling).
   - Upon successful verification, the modal closes and **immediately redirects directly to `checkout.html?id=<sareeId>`** without unnecessary detours.
2. **Returning Signed-In Patron Clicks "Buy Now":**
   - Automatically detects active verified session.
   - Skips the popup modal entirely and navigates straight to `checkout.html?id=<sareeId>`.
3. **Checkout & Order Completion (`checkout.html`):**
   - Patron confirms shipping address and selects payment method (**Razorpay Online Payment** or **Cash on Delivery**).
   - When order is placed and payment succeeds:
     - Order record is saved in Neon PostgreSQL / customer orders storage.
     - Official GST tax invoice is generated.
     - Patron is automatically redirected to `account.html?order=<orderNumber>&tab=orders`.
4. **Flipkart-Inspired Customer Dashboard (`account.html`):**
   - **Greeting Header:** "Hello, [Customer Name]" with verified primary mobile shown as strictly read-only.
   - **My Orders:** Live list of past and new orders with status tags ("Confirmed", "Dispatched") and a one-click **"📄 Download GST Tax Invoice (PDF)"** button.
   - **Profile Settings:** Edit full name, email address, and alternate phone number.
   - **Manage Addresses:** View, add, delete, and set default shipping addresses.
   - **My Wishlist:** Hearted pure silk weaves with instant links to try on in AI Drape or buy now.
   - **Help & Customer Care:** Direct links to email support (`mailto:kppsilks@gmail.com`) and WhatsApp master weaver (`+91 90808 46985`).

---

## 2. Dedicated AI Multimodal Saree Drape Engine

- **Dual-Input Architecture:**
  - **Input 1: Customer Face Photo** (Compressed 100% locally in the browser to 1600px / 80% WebP with zero network bytes on pick).
  - **Input 2: Database Saree** (Selected pure handloom silk saree from KPP catalogue with swatch image, border, pallu, and gold zari details).
- **Master Stylist Blueprint Prompt:**
  - Step 1: Analyzes the customer's facial features, natural skin tone, smile, and jewelry.
  - Step 2: Dissects the database saree body, contrast pallu, gold zari motifs, and matching blouse.
  - Step 3: Synthesizes a photorealistic 4K portrait with authentic fabric folds, pleats, and warm Chettinad heritage studio lighting.
- **Strict Quality Rule:**
  - **Zero cheap 2D oval cutout face stickers.** All synthesis is handled by real generative AI models (`gemini-2.0-flash` / `images/edits`).
  - When private API keys are not configured in production, the server returns a clean HTTP 503 instead of generating fake sticker composites.
- **Quota & Try-On Pricing:**
  - Every customer receives **2 free successful generations**.
  - On the 3rd and subsequent requests, charges the configured price (e.g. ₹49 via Razorpay).
  - Failed generations consume zero credits and can be retried safely.

---

## 3. Resolving MSG91 SMS Gateway Errors

If SMS OTP delivery fails during carrier dispatch:

| Error Code | Exact Root Cause | Immediate Fix in MSG91 Console |
|---|---|---|
| **418** | **IP Restriction / Not Whitelisted** | In your MSG91 Dashboard &rarr; **Authkey** &rarr; select your Auth Key &rarr; **Edit** &rarr; **IP Whitelist** &rarr; Disable IP restriction or add your deployment server / Cloudflare Worker IP. |
| **400** | **Template ID Missing / Archived** | In your MSG91 Dashboard &rarr; **Campaigns / SMS Flows** &rarr; verify template ID `6aff0d86d245dd469a0510d4` is active, approved by DLT, and associated with Sender ID `KPPSLK`. |
| **On-Screen Codes** | **Client-Side OTP Bypass** | **Resolved:** All hardcoded bypasses (`123456`, `sessionStorage` fallback, on-screen OTP printing) have been completely scrubbed from client files. Codes are generated cryptographically on the server only. |

---

## 4. Local Development & Testing

1. **Start Local Unified Server:**
   ```bash
   node local-server.js
   ```
   Open `http://localhost:8080/index.html` in your browser.

2. **Run Comprehensive Automated Verification Suites:**
   ```bash
   # 1. Verification of Secure Auth, Quick Buy Now Modal & Flipkart Dashboard
   node test-secure-buying-and-auth.js

   # 2. Verification of Wishlist AI Try-On, Quotas & 405 Fixes
   node test-wishlist-tryon.js

   # 3. Comprehensive End-to-End System Audit
   node test-audit-fixes.js
   ```

---

## 5. Production Cloudflare Worker Deployment

All backend endpoints (`/api/send-otp`, `/api/verify-otp`, `/api/customer-profile`, `/api/logout`, `/api/edit-image`, `/api/tryon-quota`, `/api/verify-tryon-payment`) are implemented in `worker.js` with CORS preflight and trailing-slash normalization.

1. **Deploy to Cloudflare:**
   ```bash
   npx wrangler deploy
   ```

2. **Configure Private Production Secrets (Never in code):**
   ```bash
   npx wrangler secret put MSG91_AUTH_KEY
   npx wrangler secret put MSG91_TEMPLATE_ID
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put OPENAI_API_KEY
   npx wrangler secret put RAZORPAY_KEY_ID
   npx wrangler secret put RAZORPAY_KEY_SECRET
   npx wrangler secret put DATABASE_URL
   ```
