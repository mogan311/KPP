# KPP Silks Platform — Setup, Deployment & Operations Guide

## 1. Environment Variables

Copy `.env.example` to `.env.local` for local development (never commit `.env.local` or secrets):

| Variable | Visibility | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Browser + Server) | Your Supabase project URL (`https://<ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Browser + Server) | Supabase publishable/anon key (limited by RLS). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only** | Privileged Supabase service-role key used strictly inside Next.js API routes and server helpers. Never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_APP_URL` | Public | Base URL of the deployed Next.js app (e.g. `https://kppsilks.onrender.com`). |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Public | WhatsApp business number in international digits without `+` (e.g. `918778725741`). |
| `SESSION_HASH_SALT` | **Server-Only** | Random 32+ character secret used to SHA-256 hash anonymous/authenticated session tokens before writing to `kpp_activity_sessions`. |

---

## 2. Supabase Setup & Additive Migrations

Run the SQL migrations in `supabase/migrations/` **in exact numeric order** inside **Supabase Dashboard -> SQL Editor** (or via Supabase CLI `supabase db push`):

1. `supabase/migrations/202611290001_core_and_legacy_mapping.sql`
   - Defines RBAC role permissions (`kpp_role_definitions`), extends `kpp_admin_members`, creates `kpp_customers`, `kpp_customer_addresses`, `kpp_categories`, `kpp_collections`, `kpp_colour_swatches`, `kpp_products` (with `UNIQUE` SKU + `kpp_next_sku()` sequence), `kpp_product_images`, `kpp_product_collections`, `kpp_cart_items`, `kpp_site_config`, `kpp_business_settings`, `kpp_offers`, `kpp_offer_items`, `kpp_showcase_placements`, and backfills existing `kpp_products` rows without dropping data.
2. `supabase/migrations/202611290002_erp_materials_production.sql`
   - Creates `kpp_raw_material_types`, `kpp_suppliers`, `kpp_raw_material_batches`, `kpp_raw_material_movements`, `kpp_workers`, `kpp_work_orders`, `kpp_material_issues`, `kpp_production_receipts`, `kpp_worker_ledger`, and `kpp_stock_movements`.
3. `supabase/migrations/202611290003_billing_gst_accounting.sql`
   - Creates `kpp_gst_rules`, extends `kpp_orders` & `kpp_invoices`, creates `kpp_order_items`, `kpp_invoice_sequences`, `kpp_invoice_lines`, `kpp_payments`, `kpp_credit_notes`, `kpp_returns_refunds`, `kpp_idempotency_keys`, `kpp_journal_entries`, `kpp_journal_lines`, `kpp_monthly_closes`, `kpp_activity_sessions`, and `kpp_audit_logs`.
4. `supabase/migrations/202611290004_rls_and_rpcs.sql`
   - Enables RLS across all tables, creates `kpp_is_admin()` and `kpp_has_permission()`, enforces customer vs staff isolation, and installs transactional RPCs (`kpp_next_sku`, `kpp_next_invoice_number`, `kpp_create_sale_transaction`, `kpp_issue_raw_material`, `kpp_record_production_receipt`, `kpp_close_monthly_period`, `kpp_cleanup_expired_sessions`).
5. `supabase/migrations/202611290005_storage_policies.sql`
   - Configures `kpp-product-media` (public read, admin-only write, 20MB limit, JPEG/PNG/WebP/MP4) and `kpp-invoices` (private bucket, admin-read + server service-role PDF archive).

---

## 3. Granting the First Owner Account

Customer sign-up never grants admin permissions. To bootstrap or add your initial Owner account in Supabase SQL Editor (after the user exists in **Supabase Authentication -> Users**):

```sql
INSERT INTO public.kpp_admin_members (user_id, email, full_name, role, is_active)
SELECT id, email, 'Store Owner', 'owner', true
FROM auth.users
WHERE lower(email) = 'owner@yourdomain.com'
ON CONFLICT (user_id) DO UPDATE
SET role = 'owner', is_active = true;
```

Once signed in as Owner, additional staff (`administrator`, `inventory_manager`, `production_manager`, `billing_staff`, `accountant`, `read_only`) can be assigned from **Admin -> Settings & Audit Log**.

---

## 4. Mandatory Pre-Production Business & GST Configuration

Before processing live customer orders or POS invoices:

1. **Verify Seller & Tax Identity (`/admin/settings`):**
   - `kpp_business_settings` initializes with provisional legacy Kilpattu details (`K.P. PARAMATHMAN & BROTHERS`, `33BMXPP5419A1ZX`, `is_verified_for_production = false`).
   - Confirm Legal Name, Trade Name, GSTIN, Address, State Code (`33` for Tamil Nadu), and Wastage Tolerance %, then tick **"Confirm legal name, address, and GSTIN are verified for production billing"**.
2. **Configure Active GST Rules (`/admin/reports`):**
   - No GST rates are hard-coded in application logic.
   - Add active GST rules per `tax_classification` (`silk_saree`, `cotton_saree`, `soft_silk_saree`, `blouse_piece`), `hsn_code`, price slab, rate `%`, and `effective_from` date.
   - Checkout and POS automatically reject billing with a clear message if no active GST rule covers an item's classification, price slab, and invoice date.

---

## 5. Deploying to Render

1. Connect the repository to Render (or use `render.yaml` Blueprint).
2. Configure Build & Start commands:
   - Build Command: `npm ci && npm run build`
   - Start Command: `npm run start`
   - Health Check Path: `/api/health`
3. Set all environment variables from `.env.example` in the Render Service Environment tab (keeping `SUPABASE_SERVICE_ROLE_KEY` and `SESSION_HASH_SALT` secret).

---

## 6. Operational Procedures

- **Raw Material to Finished Saree Flow:**
  1. Receive yarn/zari batch in **Raw Materials** (creates batch + `purchase_inward` movement + Raw Material Inventory journal).
  2. Create a Work Order in **Workers & Production** and issue raw material atomically (`kpp_issue_raw_material`).
  3. On return from the weaver, record finished units, finished weight, wastage, and usable leftover (`kpp_record_production_receipt`). Unexplained weight loss exceeding configured tolerance requires a reason and authorized manager approval. Accepted units increment SKU stock and accrue weaver wages in `kpp_worker_ledger`.
  4. Record wage payments and advances separately in **Workers & Production** so wages are never double-counted.
- **Returns, Refunds & Voids:**
  - Never delete issued invoices. Use **Orders -> Return / Refund** to issue a linked `kpp_credit_note` + optional inventory restock, or **Sales Ledger -> Void** (open periods only) to preserve the sequential invoice number while reversing stock.
- **Monthly Close & Session Retention:**
  - Run **Monthly Close** at month-end to lock the period snapshot (`kpp_monthly_closes`) and carry forward closing raw and finished inventory balances.
  - Schedule `SELECT public.kpp_cleanup_expired_sessions();` via Supabase `pg_cron` (or periodic maintenance) to purge expired 30-day session records.
