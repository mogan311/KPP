# Legacy Admin Repository Audit (`kpp-silks-admin`)

This document captures the exact structure, data fields, Supabase calls, UI capabilities, and architectural gaps observed in the static HTML/CSS/JavaScript admin repository prior to upgrading to the unified Next.js App Router + TypeScript + Supabase platform.

---

## 1. Existing Files

| File | Purpose |
| :--- | :--- |
| `index.html` | Single-page static admin console (3,598 lines) containing Supabase Auth sign-in, Catalog CRUD & WhatsApp-style canvas image cropper, 4-Weave Categories manager, Site Console Edits (showcases, hero/festival/craft media, offers, custom colour swatches), Customer Orders table, and Invoice Archive table. |
| `invoice.html` | Standalone Private Invoice Workspace HTML page with manual invoice form, line items table, tax mode/rate selectors, localStorage order auto-fill, print/PDF/WhatsApp controls, and live preview container. |
| `invoice.js` | Client-side logic for `invoice.html`: random bill number generation, line subtotal/GST calculation, jsPDF A4 tax invoice generation, `wa.me` share link, `localStorage` (`kpp-placed-orders`) reader, and a non-persistent `Save to archive` stub. |
| `store.css` | Shared design system tokens (`--wine: #541e29`, `--wine2: #7c3540`, `--gold: #b18b52`, `--cream: #fbf8f2`, `--ink: #2d2520`, `--muted: #80746a`, `--line: #e9e1d6`, `Playfair Display` + `DM Sans`) and responsive layout rules for storefront + admin. |
| `supabase-config.js` | Browser globals `window.KPP_SUPABASE` (`url`, `anonKey`, `whatsappNumber`) and `window.KPP_WHATSAPP_NUMBER`. |

---

## 2. Existing Supabase Resources Referenced

No SQL migration or schema files exist in `kpp-silks-admin`. All known database resources are inferred from client-side queries in `index.html`:

1. **`kpp_admin_members`**
   - Read: `.select('role,email').eq('user_id', sessionUser.id).maybeSingle()`
   - Write (insecure browser fallback): `.insert({ user_id, email, role: 'owner' })` when `sessionUser.email` matches hardcoded `KNOWN_ADMIN_EMAILS`.
   - Roles referenced: `'owner'`, `'admin'`, `'staff'`.
2. **`kpp_products`**
   - Read: `.select('*').order('created_at', { ascending: false })`
   - Write: `.insert(payload)`, `.update(payload).eq('id', ...)`, `.delete().eq('id', ...)`, `.delete().neq('id', '00000000-0000-0000-0000-000000000000')`
   - Referenced columns: `id`, `slug`, `sku`, `name`, `saree_type`, `collection_name`, `collections` (array), `category`, `mrp_inr`, `discount_percent`, `price_inr`, `colour`, `colour_hex`, `material`, `weave`, `saree_length`, `blouse_details`, `description`, `care_instructions`, `stock_count`, `is_out_of_stock`, `blouse_image_url`, `image_url`, `image_urls` (array), `is_published`, `show_in_top8`, `top8_order`, `show_in_handloom8`, `handloom8_order`, `created_by`, `created_at`, `updated_at`.
3. **`kpp_site_config`**
   - Read: `.select('config,custom_colors').eq('id', 'main').maybeSingle()`
   - Write: `.upsert({ id: 'main', config, custom_colors, updated_at, updated_by }, { onConflict: 'id' })`
   - `config` JSON shape: `hero` (`videoSrc`, `poster`), `festival` (`badge`, `title`, `description`, `image`, `buttonText`, `buttonLink`), `handloomSection` (`kicker`, `title`), `categories` (`[{ name, subtitle, image, link }]`), `offers` (`enabled`, `name`, `subtitle`, `image`, `link`, `defaultDiscount`, `items`), `craft` (`title`, `description`, `videoSrc`, `poster`).
   - `custom_colors` JSON shape: `[{ name, hex }]`.
4. **`kpp_orders`**
   - Read: `.select('id,order_number,placed_at,status,total_inr,shipping_address').order('placed_at', { ascending: false }).limit(100)`
   - Write: `.update({ status }).eq('id', id)`
   - Statuses referenced: `placed`, `confirmed`, `packed`, `shipped`, `delivered`, `cancelled`.
5. **`kpp_invoices`**
   - Read: `.select('bill_no,invoice_date,customer_name,total_inr,retention_until,source_invoice_url').order('invoice_date', { ascending: false }).limit(200)`
   - Write: None (never persisted from `invoice.js`).
6. **Storage Bucket: `kpp-product-media`**
   - Operations: `.upload(path, uploadBody, { upsert: true, contentType })` and `.getPublicUrl(path)`
   - Folders used: `products/<slug>/...`, `products/<slug>/blouse/...`, `site-console/...`.

---

## 3. Existing Capabilities to Preserve

- **Catalog Management:** Saree Type (`Silk Saree`, `Normal Saree`) paired with 4 canonical weave categories (`Kanchipuram silk saree`, `Bridal silks`, `Cotton sarees`, `Soft silks`); multi-select collections (`Premium Collection`, `Bridal Collection`, `Festive Heritage Collection`, `Master Weaver Heirloom Edition`, `Pure Handlooms`, `Linen & Soft Silk Edit`); auto-incrementing numeric SKU; MRP + Discount % → auto-calculated selling price with live storefront preview badge; colour palette + custom colour swatch creation; 10 preset highlights & 10 product notes; 1–4 saree photos + dedicated blouse photo; interactive canvas cropper (pan, zoom, rotate, 3:4 / 1:1 / circle); publish/draft & out-of-stock flags; search & category filter; showcase slot flags (`Top 8` and `Handwoven 8`).
- **Site Console & Categories:** Dedicated 4-weave category image/subtitle editor; ordered drag/button (`↑`/`↓`) slot management for Top 8 and Handwoven 8 showcases; hero video/poster upload; festival banner editor; Special Offers toggle + per-saree extra discount calculator; craft section video/poster/copy; custom colour swatch chip manager.
- **Orders & Invoice Styling:** Order status transitions; A4 PDF tax invoice layout (`#541e29` wine header, `#faf5ee` table header, seller/buyer columns, CGST+SGST / IGST breakdown, footer strip).

---

## 4. Identified Security, Architectural, and ERP Gaps

1. **No Customer Storefront in Admin Repo:** Only static admin HTML exists here (`../kpp-silks-site` links are broken outside monorepo sibling setups).
2. **Insecure Browser-Side Auth Fallback:** `index.html` embeds `KNOWN_ADMIN_EMAILS` and attempts to `INSERT` `'owner'` into `kpp_admin_members` from the browser. Must be removed completely; admin privileges must only be granted server-side/database-side by authorized owners, separated cleanly from customer sign-up.
3. **No Granular RBAC:** Only `'owner' | 'admin' | 'staff'` checked in client JS, with no permission matrix for `inventory_manager`, `production_manager`, `billing_staff`, `accountant`, or `read_only`.
4. **Non-Persistent Invoices & Browser-Side Bill Numbers:** `invoice.js` generates `KPP-YYYYMMDD-XXXX` via `Math.random()` and displays a fake success message on `Save to archive` without writing to `kpp_invoices`.
5. **Hardcoded Seller Tax Identity & Manual Tax Rate:** Seller address (`#97, Gangaiyamman Koil Street, KILPATTU-606 907...`) and GSTIN (`33BMXPP5419A1ZX`) are hardcoded in `invoice.html`/`invoice.js` without business verification status or configurable GST slabs/HSN rules.
6. **Direct Quantity Overwrites & Concurrency Risks:** No immutable stock movement ledger, no row-level locking on checkout/POS stock deduction, and `getNextAutoSku()` is vulnerable to concurrent race conditions (relies on retry loop in JS).
7. **Missing ERP Modules:**
   - No Dashboard / Real-Time Analytics / Privacy-Conscious Session Metrics
   - No Raw Materials, Suppliers, Batches, or Material Movement Ledger
   - No Artisan/Worker Profiles (100–200 weavers), Work Orders, Material Issues, Production Receipts, Weight Reconciliation/Wastage Tolerances, or Wage Accrual & Payment Ledgers
   - No Unified Online + POS Billing, Credit Notes, Returns/Refunds, or Idempotency Keys
   - No Configurable GST Engine, Accounting Journal Entries, Stock Valuation (Raw + Finished + COGS), or Monthly Period Closing / Carryover Snapshots
   - No Audit Log for sensitive admin, inventory, finance, and site-config mutations.
