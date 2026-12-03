# KPP Silks Database Schema & Legacy Data Mapping

## Overview

The PostgreSQL schema in `supabase/migrations/` uses an **additive-only** migration strategy (`202611290001` through `202611290005`) so existing `kpp_*` tables and business records are preserved intact.

## Legacy `kpp_*` Mapping

| Legacy Table / Resource | Preserved Columns | New Additive Design & Backfill |
| :--- | :--- | :--- |
| `kpp_admin_members` | `user_id`, `email`, `role` | Extended with `id`, `full_name`, `is_active`, `permissions_override`, `invited_by`. Linked to `kpp_role_definitions` supporting `owner`, `administrator`, `inventory_manager`, `production_manager`, `billing_staff`, `accountant`, `read_only` (plus legacy aliases `admin` and `staff`). Browser-side email fallback `INSERT` is removed. |
| `kpp_products` | `id`, `slug`, `sku`, `name`, `saree_type`, `collection_name`, `collections`, `category`, `mrp_inr`, `discount_percent`, `price_inr`, `colour`, `colour_hex`, `material`, `weave`, `saree_length`, `blouse_details`, `description`, `care_instructions`, `stock_count`, `is_out_of_stock`, `blouse_image_url`, `image_url`, `image_urls`, `is_published`, `show_in_top8`, `top8_order`, `show_in_handloom8`, `handloom8_order` | Extended with `category_id`, `colour_id`, `cost_price_inr`, `unit_weight_grams`, `hsn_code`, `tax_classification`, `reserved_count`, `reorder_level`, `is_archived`, and `UNIQUE` index on `sku`. Backfills `kpp_product_images`, `kpp_product_collections`, and `kpp_showcase_placements`. Concurrent SKU generation uses `kpp_next_sku()` backed by `kpp_product_sku_seq`. |
| `kpp_site_config` | `id` (`'main'`), `config`, `custom_colors`, `updated_at`, `updated_by` | Extended with `draft_config`, `is_published`, `published_at`. Seller tax & billing identity moved to `kpp_business_settings` (`is_verified_for_production = false` initially for provisional Kilpattu details). |
| `kpp_orders` | `id`, `order_number`, `placed_at`, `status`, `total_inr`, `shipping_address` | Extended with `customer_id`, `channel`, `payment_status`, `payment_method`, `subtotal_inr`, `discount_inr`, `tax_inr`, `shipping_inr`, `billing_address`, `place_of_supply_*`. Status constraint expanded cleanly to include `return_requested`, `returned`, `refunded` alongside `placed`, `confirmed`, `packed`, `shipped`, `delivered`, `cancelled`. |
| `kpp_invoices` | `bill_no`, `invoice_date`, `customer_name`, `total_inr`, `retention_until`, `source_invoice_url` | Extended into unified online + POS header with `kpp_invoice_sequences`, `kpp_invoice_lines`, `kpp_credit_notes`, `kpp_returns_refunds`, `seller_snapshot`, `tax_snapshot`, `status` (`issued|voided|credited`), and `pdf_storage_path`. |
| `kpp-product-media` | Public media bucket | Added MIME & 20MB limits and RLS policies tied to `catalog:write` / `site:write`; added private `kpp-invoices` bucket for durable PDF storage. |

## Core ERP & Accounting Invariants

1. **No silent stock overwrites:** Every stock change (production receipt, online/POS sale, return, adjustment) appends a row to `kpp_raw_material_movements` or `kpp_stock_movements`.
2. **Row-level locking (`FOR UPDATE`):** `kpp_create_sale_transaction`, `kpp_issue_raw_material`, `kpp_record_production_receipt`, and `kpp_next_invoice_number` acquire row locks to eliminate overselling, negative raw-material stock, and duplicate invoice numbers.
3. **Immutable Tax & Seller Snapshots:** Invoices store `seller_snapshot`, `tax_snapshot`, and per-line `tax_rule_snapshot` JSONB so later changes to GST rules or business settings never alter historical invoices.
4. **No Double-Counting in Profit & Valuation:**
   - Raw material purchases increase `Raw Material Inventory` (Asset).
   - Issuing material to a work order transfers value from batch stock into production.
   - Production receipts capitalize `allocated_material_cost + accrued_labor` into `Finished Goods Inventory` (Asset) and `Weaver Wages Payable` (Liability).
   - Sales recognize `Revenue` and `COGS` using unit inventory cost, while wage payments settle `Weaver Wages Payable` rather than expensing labor twice.
5. **Privacy-Conscious Session Metrics:** `kpp_activity_sessions` stores SHA-256 hashed session tokens (`session_token_hash`) with a 30-day `expires_at` retention window and `kpp_cleanup_expired_sessions()` purge function.
