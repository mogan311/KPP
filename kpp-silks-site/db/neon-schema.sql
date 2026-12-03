-- ============================================================================
-- KPP Silks - Unified Neon PostgreSQL Schema
-- Replaces all Supabase Auth, Storage, and RLS dependencies.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.kpp_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_customer_profiles (
  phone text PRIMARY KEY,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  alt_phone text NOT NULL DEFAULT '',
  addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  recently_viewed jsonb NOT NULL DEFAULT '[]'::jsonb,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_customer_state (
  customer_key text PRIMARY KEY,
  cart jsonb NOT NULL DEFAULT '[]'::jsonb,
  wishlist jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_media_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL DEFAULT 'kpp-product-media',
  path text NOT NULL,
  content_type text NOT NULL DEFAULT 'application/octet-stream',
  size_bytes int NOT NULL DEFAULT 0,
  data bytea NOT NULL,
  created_by uuid REFERENCES public.kpp_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bucket, path)
);


-- ============================================================================
-- Migration 0001: Core Identity, RBAC, Customers, Catalog & Legacy Mapping
-- Additive & idempotent: safe to run on an existing KPP Silks Supabase DB.
-- Never drops or resets existing kpp_* data.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Role & Permission Definitions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_role_definitions (
  role_key text PRIMARY KEY,
  display_name text NOT NULL,
  description text NOT NULL,
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.kpp_role_definitions (role_key, display_name, description, permissions) VALUES
  ('owner', 'Owner', 'Full system ownership including role grants, tax settings, and period close.', '["*"]'::jsonb),
  ('administrator', 'Administrator', 'Full operational management across catalog, orders, ERP, billing, and site console.', '["dashboard:read","catalog:read","catalog:write","catalog:publish","orders:read","orders:write","orders:refund","inventory:read","inventory:write","production:read","production:write","production:approve_discrepancy","billing:read","billing:pos","billing:void","gst:read","gst:write","accounting:read","accounting:close","site:read","site:write","settings:read","settings:write","audit:read"]'::jsonb),
  ('admin', 'Administrator (Legacy Alias)', 'Legacy admin role alias mapped to administrator permissions.', '["dashboard:read","catalog:read","catalog:write","catalog:publish","orders:read","orders:write","orders:refund","inventory:read","inventory:write","production:read","production:write","production:approve_discrepancy","billing:read","billing:pos","billing:void","gst:read","gst:write","accounting:read","accounting:close","site:read","site:write","settings:read","settings:write","audit:read"]'::jsonb),
  ('inventory_manager', 'Inventory Manager', 'Manages catalog stock, raw material batches, suppliers, and stock adjustments.', '["dashboard:read","catalog:read","catalog:write","orders:read","inventory:read","inventory:write","production:read"]'::jsonb),
  ('production_manager', 'Production Manager', 'Manages weavers/workers, work orders, raw material issues, and production receipts.', '["dashboard:read","catalog:read","inventory:read","inventory:write","production:read","production:write","production:approve_discrepancy"]'::jsonb),
  ('billing_staff', 'Billing Staff', 'Operates POS billing, order fulfilment, invoices, and credit notes.', '["dashboard:read","catalog:read","orders:read","orders:write","billing:read","billing:pos","gst:read"]'::jsonb),
  ('accountant', 'Accountant', 'Manages GST rules, sales ledger, worker wage payments, accounting reports, and monthly close.', '["dashboard:read","orders:read","orders:refund","inventory:read","production:read","billing:read","billing:void","gst:read","gst:write","accounting:read","accounting:close","audit:read"]'::jsonb),
  ('read_only', 'Read-Only Staff', 'View-only access across permitted operational modules.', '["dashboard:read","catalog:read","orders:read","inventory:read","production:read","billing:read","gst:read","accounting:read","site:read"]'::jsonb),
  ('staff', 'Staff (Legacy Alias)', 'Legacy staff role alias mapped to read-only permissions.', '["dashboard:read","catalog:read","orders:read","inventory:read","production:read","billing:read","gst:read","accounting:read","site:read"]'::jsonb)
ON CONFLICT (role_key) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  permissions = EXCLUDED.permissions;

-- ----------------------------------------------------------------------------
-- 2. Admin Memberships (Preserve & extend existing kpp_admin_members)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_admin_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES public.kpp_users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  role text NOT NULL DEFAULT 'read_only',
  is_active boolean NOT NULL DEFAULT true,
  permissions_override jsonb NOT NULL DEFAULT '[]'::jsonb,
  invited_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kpp_admin_members
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS permissions_override jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES public.kpp_users(id),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.kpp_admin_members'::regclass
      AND conname = 'kpp_admin_members_role_fkey'
  ) THEN
    ALTER TABLE public.kpp_admin_members
      ADD CONSTRAINT kpp_admin_members_role_fkey
      FOREIGN KEY (role) REFERENCES public.kpp_role_definitions(role_key);
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_kpp_admin_members_user_id ON public.kpp_admin_members(user_id);
CREATE INDEX IF NOT EXISTS idx_kpp_admin_members_email ON public.kpp_admin_members(lower(email));

-- ----------------------------------------------------------------------------
-- 3. Customer Profiles, Addresses & Cart
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_customers (
  id uuid PRIMARY KEY REFERENCES public.kpp_users(id) ON DELETE CASCADE,
  email text,
  full_name text NOT NULL DEFAULT '',
  phone text,
  gstin text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_customers_created_at ON public.kpp_customers(created_at DESC);

CREATE TABLE IF NOT EXISTS public.kpp_customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.kpp_customers(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  recipient_name text NOT NULL,
  phone text NOT NULL,
  line1 text NOT NULL,
  line2 text,
  city text NOT NULL,
  state text NOT NULL,
  state_code text,
  pincode text NOT NULL,
  country text NOT NULL DEFAULT 'India',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_customer_addresses_customer ON public.kpp_customer_addresses(customer_id);

-- ----------------------------------------------------------------------------
-- 4. Catalog Taxonomy: Categories, Collections, Colour Swatches
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text UNIQUE NOT NULL,
  saree_type text NOT NULL CHECK (saree_type IN ('Silk Saree', 'Normal Saree')),
  subtitle text NOT NULL DEFAULT '',
  image_url text,
  link text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.kpp_categories (slug, name, saree_type, subtitle, image_url, link, sort_order) VALUES
  ('kanchipuram-silk-saree', 'Kanchipuram silk saree', 'Silk Saree', 'Heirloom Korvai Masterpiece', 'assets/story-kanchipuram.png', 'collection.html?category=Kanchipuram+silk+saree', 1),
  ('bridal-silks', 'Bridal silks', 'Silk Saree', 'Made for eternal vows', 'assets/kpp-festival-editorial.png', 'collection.html?category=Bridal+silks', 2),
  ('cotton-sarees', 'Cotton sarees', 'Normal Saree', 'Everyday elegance, every thread', 'assets/kpp-banarasi-edit.jpg', 'collection.html?category=Cotton+sarees', 3),
  ('soft-silks', 'Soft silks', 'Normal Saree', 'Light as a lovely thought', 'assets/kpp-modern-sarees.jpg', 'collection.html?category=Soft+silks', 4)
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.kpp_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text UNIQUE NOT NULL,
  description text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.kpp_collections (slug, name, sort_order) VALUES
  ('premium-collection', 'Premium Collection', 1),
  ('bridal-collection', 'Bridal Collection', 2),
  ('festive-heritage-collection', 'Festive Heritage Collection', 3),
  ('master-weaver-heirloom-edition', 'Master Weaver Heirloom Edition', 4),
  ('pure-handlooms', 'Pure Handlooms', 5),
  ('linen-soft-silk-edit', 'Linen & Soft Silk Edit', 6)
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.kpp_colour_swatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  slug text UNIQUE NOT NULL,
  hex_code text NOT NULL CHECK (hex_code ~ '^#[0-9A-Fa-f]{6}$'),
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.kpp_colour_swatches (name, slug, hex_code, is_system, sort_order) VALUES
  ('Red', 'red', '#b72632', true, 1),
  ('Crimson', 'crimson', '#9e1b32', true, 2),
  ('Maroon', 'maroon', '#6d1026', true, 3),
  ('Wine', 'wine', '#541e29', true, 4),
  ('Pink', 'pink', '#cf7d9b', true, 5),
  ('Rose', 'rose', '#c87888', true, 6),
  ('Magenta', 'magenta', '#a82068', true, 7),
  ('Orange', 'orange', '#da762d', true, 8),
  ('Coral', 'coral', '#e06855', true, 9),
  ('Peach', 'peach', '#efb296', true, 10),
  ('Yellow', 'yellow', '#d4b400', true, 11),
  ('Mustard', 'mustard', '#c39318', true, 12),
  ('Gold', 'gold', '#b18b52', true, 13),
  ('Green', 'green', '#39704d', true, 14),
  ('Emerald', 'emerald', '#1e6b4a', true, 15),
  ('Olive', 'olive', '#6b7a59', true, 16),
  ('Mint', 'mint', '#8ec5a8', true, 17),
  ('Teal', 'teal', '#348b8b', true, 18),
  ('Peacock Blue', 'peacock-blue', '#1e6478', true, 19),
  ('Blue', 'blue', '#4365a0', true, 20),
  ('Royal Blue', 'royal-blue', '#24468e', true, 21),
  ('Navy', 'navy', '#273657', true, 22),
  ('Sky Blue', 'sky-blue', '#7aa9cf', true, 23),
  ('Purple', 'purple', '#8060a0', true, 24),
  ('Lavender', 'lavender', '#a78ec3', true, 25),
  ('Brown', 'brown', '#80533e', true, 26),
  ('Bronze', 'bronze', '#8c5a32', true, 27),
  ('Beige', 'beige', '#d9c7a7', true, 28),
  ('Cream', 'cream', '#f3ebd9', true, 29),
  ('Ivory', 'ivory', '#f8f3e9', true, 30),
  ('Black', 'black', '#282422', true, 31),
  ('Grey', 'grey', '#7f7d79', true, 32),
  ('Silver', 'silver', '#c0c2c9', true, 33),
  ('White', 'white', '#ffffff', true, 34)
ON CONFLICT (name) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. Products (Preserve & extend kpp_products + normalized child tables)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.kpp_product_sku_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.kpp_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  sku text UNIQUE NOT NULL,
  name text NOT NULL,
  saree_type text NOT NULL DEFAULT 'Silk Saree',
  collection_name text,
  collections text[] NOT NULL DEFAULT ARRAY['Pure Handlooms']::text[],
  category text NOT NULL DEFAULT 'Kanchipuram silk saree',
  category_id uuid REFERENCES public.kpp_categories(id),
  mrp_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (mrp_inr >= 0),
  discount_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 99),
  price_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_inr >= 0),
  cost_price_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (cost_price_inr >= 0),
  colour text,
  colour_hex text,
  colour_id uuid REFERENCES public.kpp_colour_swatches(id),
  material text,
  weave text,
  saree_length text,
  blouse_details text,
  unit_weight_grams numeric(10,2) DEFAULT 650,
  hsn_code text NOT NULL DEFAULT '5007',
  tax_classification text NOT NULL DEFAULT 'silk_saree',
  description text,
  care_instructions text,
  stock_count int NOT NULL DEFAULT 0 CHECK (stock_count >= 0),
  reserved_count int NOT NULL DEFAULT 0 CHECK (reserved_count >= 0),
  reorder_level int NOT NULL DEFAULT 2 CHECK (reorder_level >= 0),
  is_out_of_stock boolean NOT NULL DEFAULT false,
  blouse_image_url text,
  image_url text,
  image_urls text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_published boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  show_in_top8 boolean NOT NULL DEFAULT false,
  top8_order int NOT NULL DEFAULT 0,
  show_in_handloom8 boolean NOT NULL DEFAULT false,
  handloom8_order int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kpp_products
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.kpp_categories(id),
  ADD COLUMN IF NOT EXISTS colour_id uuid REFERENCES public.kpp_colour_swatches(id),
  ADD COLUMN IF NOT EXISTS cost_price_inr numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unit_weight_grams numeric(10,2) DEFAULT 650,
  ADD COLUMN IF NOT EXISTS hsn_code text NOT NULL DEFAULT '5007',
  ADD COLUMN IF NOT EXISTS tax_classification text NOT NULL DEFAULT 'silk_saree',
  ADD COLUMN IF NOT EXISTS reserved_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reorder_level int NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_out_of_stock boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blouse_image_url text,
  ADD COLUMN IF NOT EXISTS stock_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS mrp_inr numeric(12,2),
  ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS saree_type text NOT NULL DEFAULT 'Silk Saree',
  ADD COLUMN IF NOT EXISTS collections text[] NOT NULL DEFAULT ARRAY['Pure Handlooms']::text[],
  ADD COLUMN IF NOT EXISTS show_in_top8 boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS top8_order int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS show_in_handloom8 boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS handloom8_order int NOT NULL DEFAULT 0;

-- Ensure SKU is unique even on pre-existing tables
CREATE UNIQUE INDEX IF NOT EXISTS idx_kpp_products_sku_unique ON public.kpp_products(sku);
CREATE INDEX IF NOT EXISTS idx_kpp_products_category ON public.kpp_products(category);
CREATE INDEX IF NOT EXISTS idx_kpp_products_published ON public.kpp_products(is_published, is_archived);
CREATE INDEX IF NOT EXISTS idx_kpp_products_top8 ON public.kpp_products(show_in_top8, top8_order);
CREATE INDEX IF NOT EXISTS idx_kpp_products_handloom8 ON public.kpp_products(show_in_handloom8, handloom8_order);

-- Sync SKU sequence above any existing numeric SKUs
DO $$
DECLARE
  v_max bigint;
BEGIN
  SELECT COALESCE(MAX(sku::bigint), 0)
  INTO v_max
  FROM public.kpp_products
  WHERE sku ~ '^[0-9]+$';
  IF v_max >= 1 THEN
    PERFORM setval('public.kpp_product_sku_seq', v_max, true);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.kpp_product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.kpp_products(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  image_role text NOT NULL DEFAULT 'gallery' CHECK (image_role IN ('primary', 'gallery', 'blouse')),
  sort_order int NOT NULL DEFAULT 0,
  alt_text text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_product_images_product ON public.kpp_product_images(product_id, sort_order);

CREATE TABLE IF NOT EXISTS public.kpp_product_collections (
  product_id uuid NOT NULL REFERENCES public.kpp_products(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES public.kpp_collections(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, collection_id)
);

CREATE TABLE IF NOT EXISTS public.kpp_cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.kpp_customers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.kpp_products(id) ON DELETE CASCADE,
  quantity int NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, product_id)
);

-- ----------------------------------------------------------------------------
-- 6. Site Configuration, Business Settings, Offers & Showcase Placements
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_site_config (
  id text PRIMARY KEY DEFAULT 'main',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  draft_config jsonb,
  custom_colors jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_published boolean NOT NULL DEFAULT true,
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.kpp_users(id)
);

ALTER TABLE public.kpp_site_config
  ADD COLUMN IF NOT EXISTS draft_config jsonb,
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

CREATE TABLE IF NOT EXISTS public.kpp_business_settings (
  id text PRIMARY KEY DEFAULT 'default',
  legal_name text NOT NULL,
  trade_name text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text,
  city text NOT NULL,
  state text NOT NULL,
  state_code text NOT NULL,
  pincode text NOT NULL,
  gstin text NOT NULL,
  pan text,
  phone text,
  email text,
  website text,
  invoice_series_online text NOT NULL DEFAULT 'ONL',
  invoice_series_pos text NOT NULL DEFAULT 'POS',
  fiscal_year_start_month int NOT NULL DEFAULT 4 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
  wastage_tolerance_pct numeric(5,2) NOT NULL DEFAULT 3.50 CHECK (wastage_tolerance_pct >= 0 AND wastage_tolerance_pct <= 50),
  is_verified_for_production boolean NOT NULL DEFAULT false,
  verification_notes text DEFAULT 'Provisional seller details migrated from legacy invoice template. Verify GSTIN, legal name, and address before production billing.',
  verified_by uuid REFERENCES public.kpp_users(id),
  verified_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.kpp_users(id)
);

INSERT INTO public.kpp_business_settings (
  id, legal_name, trade_name, address_line1, address_line2, city, state, state_code, pincode, gstin, phone, website, is_verified_for_production
) VALUES (
  'default',
  'K.P. PARAMATHMAN & BROTHERS',
  'KPP Silks',
  '#97, Gangaiyamman Koil Street',
  'KILPATTU, Polur Tk. (Via) Arani (Tvm. Dt.)',
  'Kilpattu',
  'Tamil Nadu',
  '33',
  '606907',
  '33BMXPP5419A1ZX',
  '+91 8778725741',
  'kppsilks.com',
  false
) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.kpp_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Special Offers',
  subtitle text NOT NULL DEFAULT '',
  banner_image_url text,
  is_enabled boolean NOT NULL DEFAULT false,
  default_discount_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (default_discount_pct >= 0 AND default_discount_pct <= 90),
  starts_at timestamptz,
  ends_at timestamptz,
  updated_by uuid REFERENCES public.kpp_users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_offer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL REFERENCES public.kpp_offers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.kpp_products(id) ON DELETE CASCADE,
  extra_discount_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (extra_discount_pct >= 0 AND extra_discount_pct <= 90),
  sort_order int NOT NULL DEFAULT 0,
  UNIQUE (offer_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.kpp_showcase_placements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_key text NOT NULL CHECK (placement_key IN ('top8', 'handloom8')),
  product_id uuid NOT NULL REFERENCES public.kpp_products(id) ON DELETE CASCADE,
  sort_order int NOT NULL CHECK (sort_order BETWEEN 1 AND 8),
  UNIQUE (placement_key, product_id),
  UNIQUE (placement_key, sort_order)
);

-- ----------------------------------------------------------------------------
-- 7. Backfill Legacy Catalog Data into Normalized Tables (Idempotent)
-- ----------------------------------------------------------------------------
UPDATE public.kpp_products p
SET category_id = c.id
FROM public.kpp_categories c
WHERE p.category_id IS NULL
  AND lower(trim(p.category)) = lower(c.name);

UPDATE public.kpp_products p
SET colour_id = cs.id
FROM public.kpp_colour_swatches cs
WHERE p.colour_id IS NULL
  AND p.colour IS NOT NULL
  AND lower(trim(p.colour)) = lower(cs.name);

INSERT INTO public.kpp_product_images (product_id, image_url, image_role, sort_order)
SELECT p.id, img.url,
  CASE
    WHEN p.blouse_image_url IS NOT NULL AND img.url = p.blouse_image_url THEN 'blouse'
    WHEN img.ord = 1 THEN 'primary'
    ELSE 'gallery'
  END,
  img.ord
FROM public.kpp_products p
CROSS JOIN LATERAL unnest(COALESCE(p.image_urls, ARRAY[]::text[])) WITH ORDINALITY AS img(url, ord)
WHERE NOT EXISTS (
  SELECT 1 FROM public.kpp_product_images pi WHERE pi.product_id = p.id
);

INSERT INTO public.kpp_product_collections (product_id, collection_id)
SELECT DISTINCT p.id, col.id
FROM public.kpp_products p
CROSS JOIN LATERAL unnest(COALESCE(p.collections, ARRAY[]::text[])) AS cname
JOIN public.kpp_collections col ON lower(col.name) = lower(trim(cname))
ON CONFLICT DO NOTHING;

INSERT INTO public.kpp_showcase_placements (placement_key, product_id, sort_order)
SELECT 'top8', id, LEAST(8, GREATEST(1, ROW_NUMBER() OVER (ORDER BY top8_order ASC, created_at DESC)))
FROM public.kpp_products
WHERE show_in_top8 = true
ON CONFLICT DO NOTHING;

INSERT INTO public.kpp_showcase_placements (placement_key, product_id, sort_order)
SELECT 'handloom8', id, LEAST(8, GREATEST(1, ROW_NUMBER() OVER (ORDER BY handloom8_order ASC, created_at DESC)))
FROM public.kpp_products
WHERE show_in_handloom8 = true
ON CONFLICT DO NOTHING;


-- ============================================================================
-- Migration 0002: Raw Materials, Suppliers, Workers (Weavers) & Production ERP
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Raw Material Types & Suppliers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_raw_material_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('silk_yarn', 'zari', 'cotton_yarn', 'dye', 'consumable', 'other')),
  unit_of_measure text NOT NULL DEFAULT 'grams' CHECK (unit_of_measure IN ('grams', 'kg', 'meters', 'pieces')),
  reorder_level_grams numeric(14,2) NOT NULL DEFAULT 5000 CHECK (reorder_level_grams >= 0),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  contact_person text,
  phone text,
  email text,
  gstin text,
  address text,
  state text,
  state_code text,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. Raw Material Inward Batches & Immutable Movements
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_raw_material_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_type_id uuid NOT NULL REFERENCES public.kpp_raw_material_types(id),
  supplier_id uuid REFERENCES public.kpp_suppliers(id),
  batch_number text UNIQUE NOT NULL,
  received_qty_grams numeric(14,2) NOT NULL CHECK (received_qty_grams > 0),
  available_qty_grams numeric(14,2) NOT NULL CHECK (available_qty_grams >= 0 AND available_qty_grams <= received_qty_grams),
  purchase_cost_inr numeric(14,2) NOT NULL CHECK (purchase_cost_inr >= 0),
  unit_cost_per_gram_inr numeric(14,4) GENERATED ALWAYS AS (
    CASE WHEN received_qty_grams > 0 THEN purchase_cost_inr / received_qty_grams ELSE 0 END
  ) STORED,
  supplier_invoice_no text,
  received_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_raw_batches_material ON public.kpp_raw_material_batches(material_type_id);
CREATE INDEX IF NOT EXISTS idx_kpp_raw_batches_received_date ON public.kpp_raw_material_batches(received_date DESC);

CREATE TABLE IF NOT EXISTS public.kpp_raw_material_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.kpp_raw_material_batches(id),
  material_type_id uuid NOT NULL REFERENCES public.kpp_raw_material_types(id),
  movement_type text NOT NULL CHECK (movement_type IN (
    'purchase_inward',
    'work_order_issue',
    'work_order_return',
    'wastage_adjustment',
    'opening_balance',
    'manual_adjustment'
  )),
  quantity_delta_grams numeric(14,2) NOT NULL,
  unit_cost_per_gram_inr numeric(14,4) NOT NULL DEFAULT 0,
  value_delta_inr numeric(14,2) NOT NULL DEFAULT 0,
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_raw_movements_batch ON public.kpp_raw_material_movements(batch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kpp_raw_movements_type ON public.kpp_raw_material_movements(movement_type, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. Workers / Master Weavers (100-200+ profiles)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_code text UNIQUE NOT NULL,
  full_name text NOT NULL,
  phone text,
  village_or_address text,
  loom_type text NOT NULL DEFAULT 'Pit Loom',
  specialization text,
  default_wage_per_unit_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (default_wage_per_unit_inr >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'on_leave')),
  upi_or_bank_info text,
  joined_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_workers_status ON public.kpp_workers(status);

-- ----------------------------------------------------------------------------
-- 4. Work Orders, Material Issues, Production Receipts & Reconciliation
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.kpp_work_order_seq START WITH 1001 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.kpp_prod_receipt_seq START WITH 1001 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.kpp_work_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_number text UNIQUE NOT NULL,
  worker_id uuid NOT NULL REFERENCES public.kpp_workers(id),
  product_id uuid REFERENCES public.kpp_products(id),
  target_sku text,
  design_name text NOT NULL,
  expected_units int NOT NULL DEFAULT 1 CHECK (expected_units > 0),
  agreed_rate_per_unit_inr numeric(12,2) NOT NULL CHECK (agreed_rate_per_unit_inr >= 0),
  issued_date date NOT NULL DEFAULT CURRENT_DATE,
  expected_completion_date date,
  total_issued_grams numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_issued_grams >= 0),
  total_issued_cost_inr numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_issued_cost_inr >= 0),
  total_received_units int NOT NULL DEFAULT 0 CHECK (total_received_units >= 0),
  total_finished_grams numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_finished_grams >= 0),
  total_wastage_grams numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_wastage_grams >= 0),
  total_returned_leftover_grams numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_returned_leftover_grams >= 0),
  total_discrepancy_grams numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'in_progress', 'partially_received', 'completed', 'cancelled')),
  notes text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_work_orders_worker ON public.kpp_work_orders(worker_id, status);
CREATE INDEX IF NOT EXISTS idx_kpp_work_orders_product ON public.kpp_work_orders(product_id);

CREATE TABLE IF NOT EXISTS public.kpp_material_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id uuid NOT NULL REFERENCES public.kpp_work_orders(id) ON DELETE RESTRICT,
  batch_id uuid NOT NULL REFERENCES public.kpp_raw_material_batches(id) ON DELETE RESTRICT,
  material_type_id uuid NOT NULL REFERENCES public.kpp_raw_material_types(id),
  issued_qty_grams numeric(14,2) NOT NULL CHECK (issued_qty_grams > 0),
  unit_cost_per_gram_inr numeric(14,4) NOT NULL CHECK (unit_cost_per_gram_inr >= 0),
  total_cost_inr numeric(14,2) NOT NULL CHECK (total_cost_inr >= 0),
  issued_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  issued_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_material_issues_wo ON public.kpp_material_issues(work_order_id);

CREATE TABLE IF NOT EXISTS public.kpp_production_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number text UNIQUE NOT NULL,
  work_order_id uuid NOT NULL REFERENCES public.kpp_work_orders(id) ON DELETE RESTRICT,
  worker_id uuid NOT NULL REFERENCES public.kpp_workers(id),
  product_id uuid NOT NULL REFERENCES public.kpp_products(id),
  finished_units int NOT NULL CHECK (finished_units >= 0),
  accepted_units int NOT NULL CHECK (accepted_units >= 0 AND accepted_units <= finished_units),
  finished_weight_grams numeric(14,2) NOT NULL CHECK (finished_weight_grams >= 0),
  wastage_grams numeric(14,2) NOT NULL DEFAULT 0 CHECK (wastage_grams >= 0),
  usable_leftover_grams numeric(14,2) NOT NULL DEFAULT 0 CHECK (usable_leftover_grams >= 0),
  returned_to_batch_id uuid REFERENCES public.kpp_raw_material_batches(id),
  unexplained_discrepancy_grams numeric(14,2) NOT NULL DEFAULT 0,
  discrepancy_pct numeric(7,3) NOT NULL DEFAULT 0,
  exceeded_tolerance boolean NOT NULL DEFAULT false,
  discrepancy_reason text,
  discrepancy_approved_by uuid REFERENCES public.kpp_users(id),
  discrepancy_approved_at timestamptz,
  quality_status text NOT NULL DEFAULT 'accepted' CHECK (quality_status IN ('accepted', 'partial', 'rejected', 'rework')),
  agreed_labor_rate_inr numeric(12,2) NOT NULL CHECK (agreed_labor_rate_inr >= 0),
  total_labor_earned_inr numeric(14,2) NOT NULL CHECK (total_labor_earned_inr >= 0),
  material_cost_allocated_inr numeric(14,2) NOT NULL DEFAULT 0 CHECK (material_cost_allocated_inr >= 0),
  unit_production_cost_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (unit_production_cost_inr >= 0),
  received_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  received_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_prod_receipts_wo ON public.kpp_production_receipts(work_order_id);
CREATE INDEX IF NOT EXISTS idx_kpp_prod_receipts_worker ON public.kpp_production_receipts(worker_id, received_date DESC);

-- ----------------------------------------------------------------------------
-- 5. Worker Earnings, Advances & Payments Ledger (Immutable)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_worker_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.kpp_workers(id) ON DELETE RESTRICT,
  entry_type text NOT NULL CHECK (entry_type IN (
    'wage_accrual',
    'advance_given',
    'advance_recovery',
    'wage_payment',
    'bonus',
    'deduction'
  )),
  direction text NOT NULL CHECK (direction IN ('credit', 'debit')),
  amount_inr numeric(14,2) NOT NULL CHECK (amount_inr > 0),
  payment_method text,
  payment_reference text,
  work_order_id uuid REFERENCES public.kpp_work_orders(id),
  production_receipt_id uuid REFERENCES public.kpp_production_receipts(id),
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_worker_ledger_worker ON public.kpp_worker_ledger(worker_id, entry_date DESC);

-- ----------------------------------------------------------------------------
-- 6. Finished-Goods Stock Movements (Immutable)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.kpp_products(id) ON DELETE RESTRICT,
  movement_type text NOT NULL CHECK (movement_type IN (
    'opening',
    'production_receipt',
    'online_sale',
    'pos_sale',
    'online_reservation',
    'reservation_release',
    'customer_return',
    'void_reversal',
    'manual_adjustment'
  )),
  quantity_delta int NOT NULL,
  reserved_delta int NOT NULL DEFAULT 0,
  unit_cost_inr numeric(12,2) NOT NULL DEFAULT 0,
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_stock_movements_product ON public.kpp_stock_movements(product_id, created_at DESC);


-- ============================================================================
-- Migration 0003: Orders, Unified Online+POS Billing, GST Engine,
-- Accounting Ledgers, Monthly Close, Sessions & Audit Log
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Configurable GST Engine (Effective dates, HSN, price slabs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_gst_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_name text NOT NULL,
  tax_classification text NOT NULL,
  hsn_code text NOT NULL,
  min_unit_price_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (min_unit_price_inr >= 0),
  max_unit_price_inr numeric(12,2) CHECK (max_unit_price_inr IS NULL OR max_unit_price_inr >= min_unit_price_inr),
  gst_rate_pct numeric(5,2) NOT NULL CHECK (gst_rate_pct >= 0 AND gst_rate_pct <= 28),
  effective_from date NOT NULL,
  effective_to date CHECK (effective_to IS NULL OR effective_to >= effective_from),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_gst_rules_lookup
  ON public.kpp_gst_rules(tax_classification, is_active, effective_from, effective_to);

-- Note: No GST rates are hard-coded in application logic or invented.
-- Admins configure active GST slabs in Settings -> GST Rules before billing.

-- ----------------------------------------------------------------------------
-- 2. Orders, Order Items, Payments, Returns & Idempotency
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.kpp_order_seq START WITH 1001 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.kpp_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text UNIQUE NOT NULL,
  customer_id uuid REFERENCES public.kpp_customers(id),
  channel text NOT NULL DEFAULT 'online' CHECK (channel IN ('online', 'pos')),
  status text NOT NULL DEFAULT 'placed' CHECK (status IN (
    'placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'return_requested', 'returned', 'refunded'
  )),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'partially_refunded')),
  payment_method text,
  subtotal_inr numeric(14,2) NOT NULL DEFAULT 0,
  discount_inr numeric(14,2) NOT NULL DEFAULT 0,
  tax_inr numeric(14,2) NOT NULL DEFAULT 0,
  shipping_inr numeric(14,2) NOT NULL DEFAULT 0,
  total_inr numeric(14,2) NOT NULL DEFAULT 0,
  shipping_address jsonb,
  billing_address jsonb,
  place_of_supply_state text,
  place_of_supply_code text,
  notes text,
  placed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kpp_orders
  ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.kpp_customers(id),
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS subtotal_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS billing_address jsonb,
  ADD COLUMN IF NOT EXISTS place_of_supply_state text,
  ADD COLUMN IF NOT EXISTS place_of_supply_code text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Ensure status check permits returns/refunds while preserving legacy values
DO $$
BEGIN
  ALTER TABLE public.kpp_orders DROP CONSTRAINT IF EXISTS kpp_orders_status_check;
  ALTER TABLE public.kpp_orders
    ADD CONSTRAINT kpp_orders_status_check CHECK (status IN (
      'placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'return_requested', 'returned', 'refunded'
    ));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_kpp_orders_placed_at ON public.kpp_orders(placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_kpp_orders_customer ON public.kpp_orders(customer_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_kpp_orders_status ON public.kpp_orders(status);

CREATE TABLE IF NOT EXISTS public.kpp_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.kpp_orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.kpp_products(id),
  sku text NOT NULL,
  product_name text NOT NULL,
  hsn_code text NOT NULL DEFAULT '5007',
  tax_classification text NOT NULL DEFAULT 'silk_saree',
  quantity int NOT NULL CHECK (quantity > 0),
  unit_mrp_inr numeric(12,2) NOT NULL DEFAULT 0,
  unit_price_inr numeric(12,2) NOT NULL DEFAULT 0,
  unit_cost_inr numeric(12,2) NOT NULL DEFAULT 0,
  discount_inr numeric(12,2) NOT NULL DEFAULT 0,
  taxable_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  gst_rate_pct numeric(5,2) NOT NULL DEFAULT 0,
  tax_amount_inr numeric(14,2) NOT NULL DEFAULT 0,
  line_total_inr numeric(14,2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_kpp_order_items_order ON public.kpp_order_items(order_id);

-- ----------------------------------------------------------------------------
-- 3. Unified Invoices, Sequences, Lines, Credit Notes & Payments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_invoice_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_code text NOT NULL,
  fiscal_year text NOT NULL,
  last_number int NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (series_code, fiscal_year)
);

CREATE TABLE IF NOT EXISTS public.kpp_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_no text UNIQUE NOT NULL,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  fiscal_year text NOT NULL DEFAULT '2026-27',
  series_code text NOT NULL DEFAULT 'POS',
  sequence_no int NOT NULL DEFAULT 0,
  channel text NOT NULL DEFAULT 'pos' CHECK (channel IN ('online', 'pos')),
  order_id uuid REFERENCES public.kpp_orders(id),
  customer_id uuid REFERENCES public.kpp_customers(id),
  customer_name text NOT NULL,
  customer_email text,
  customer_phone text,
  customer_gstin text,
  billing_address text,
  place_of_supply_state text,
  place_of_supply_code text,
  tax_mode text NOT NULL DEFAULT 'intra' CHECK (tax_mode IN ('intra', 'inter', 'exempt')),
  subtotal_inr numeric(14,2) NOT NULL DEFAULT 0,
  discount_inr numeric(14,2) NOT NULL DEFAULT 0,
  taxable_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  cgst_inr numeric(14,2) NOT NULL DEFAULT 0,
  sgst_inr numeric(14,2) NOT NULL DEFAULT 0,
  igst_inr numeric(14,2) NOT NULL DEFAULT 0,
  total_inr numeric(14,2) NOT NULL DEFAULT 0,
  payment_method text,
  payment_status text NOT NULL DEFAULT 'paid',
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'voided', 'credited', 'partially_credited')),
  void_reason text,
  voided_by uuid REFERENCES public.kpp_users(id),
  voided_at timestamptz,
  seller_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  tax_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  retention_until date NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '8 years')::date,
  source_invoice_url text,
  pdf_storage_path text,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kpp_invoices
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS fiscal_year text NOT NULL DEFAULT '2026-27',
  ADD COLUMN IF NOT EXISTS series_code text NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN IF NOT EXISTS sequence_no int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'pos',
  ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES public.kpp_orders(id),
  ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.kpp_customers(id),
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS customer_phone text,
  ADD COLUMN IF NOT EXISTS customer_gstin text,
  ADD COLUMN IF NOT EXISTS billing_address text,
  ADD COLUMN IF NOT EXISTS place_of_supply_state text,
  ADD COLUMN IF NOT EXISTS place_of_supply_code text,
  ADD COLUMN IF NOT EXISTS tax_mode text NOT NULL DEFAULT 'intra',
  ADD COLUMN IF NOT EXISTS subtotal_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS taxable_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_inr numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'issued',
  ADD COLUMN IF NOT EXISTS void_reason text,
  ADD COLUMN IF NOT EXISTS voided_by uuid REFERENCES public.kpp_users(id),
  ADD COLUMN IF NOT EXISTS voided_at timestamptz,
  ADD COLUMN IF NOT EXISTS seller_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tax_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS pdf_storage_path text,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.kpp_users(id),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_kpp_invoices_bill_no_unique ON public.kpp_invoices(bill_no);
CREATE INDEX IF NOT EXISTS idx_kpp_invoices_date ON public.kpp_invoices(invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_kpp_invoices_order ON public.kpp_invoices(order_id);

CREATE TABLE IF NOT EXISTS public.kpp_invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.kpp_invoices(id) ON DELETE RESTRICT,
  product_id uuid REFERENCES public.kpp_products(id),
  sku text NOT NULL,
  description text NOT NULL,
  hsn_code text NOT NULL DEFAULT '5007',
  tax_classification text NOT NULL DEFAULT 'silk_saree',
  quantity int NOT NULL CHECK (quantity > 0),
  unit_rate_inr numeric(12,2) NOT NULL CHECK (unit_rate_inr >= 0),
  discount_inr numeric(12,2) NOT NULL DEFAULT 0,
  taxable_value_inr numeric(14,2) NOT NULL CHECK (taxable_value_inr >= 0),
  gst_rate_pct numeric(5,2) NOT NULL DEFAULT 0,
  cgst_rate_pct numeric(5,2) NOT NULL DEFAULT 0,
  cgst_amount_inr numeric(14,2) NOT NULL DEFAULT 0,
  sgst_rate_pct numeric(5,2) NOT NULL DEFAULT 0,
  sgst_amount_inr numeric(14,2) NOT NULL DEFAULT 0,
  igst_rate_pct numeric(5,2) NOT NULL DEFAULT 0,
  igst_amount_inr numeric(14,2) NOT NULL DEFAULT 0,
  line_total_inr numeric(14,2) NOT NULL CHECK (line_total_inr >= 0),
  tax_rule_id uuid REFERENCES public.kpp_gst_rules(id),
  tax_rule_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_kpp_invoice_lines_invoice ON public.kpp_invoice_lines(invoice_id);

CREATE TABLE IF NOT EXISTS public.kpp_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.kpp_orders(id),
  invoice_id uuid REFERENCES public.kpp_invoices(id),
  channel text NOT NULL CHECK (channel IN ('online', 'pos')),
  payment_method text NOT NULL CHECK (payment_method IN ('upi', 'card', 'netbanking', 'cash', 'bank_transfer', 'cod')),
  provider_ref text,
  amount_inr numeric(14,2) NOT NULL CHECK (amount_inr >= 0),
  status text NOT NULL DEFAULT 'captured' CHECK (status IN ('pending', 'captured', 'failed', 'refunded', 'partially_refunded')),
  paid_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_number text UNIQUE NOT NULL,
  invoice_id uuid NOT NULL REFERENCES public.kpp_invoices(id) ON DELETE RESTRICT,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  reason text NOT NULL,
  taxable_value_inr numeric(14,2) NOT NULL CHECK (taxable_value_inr >= 0),
  cgst_inr numeric(14,2) NOT NULL DEFAULT 0,
  sgst_inr numeric(14,2) NOT NULL DEFAULT 0,
  igst_inr numeric(14,2) NOT NULL DEFAULT 0,
  total_inr numeric(14,2) NOT NULL CHECK (total_inr >= 0),
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'applied', 'cancelled')),
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_returns_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_number text UNIQUE NOT NULL,
  order_id uuid REFERENCES public.kpp_orders(id),
  invoice_id uuid REFERENCES public.kpp_invoices(id),
  credit_note_id uuid REFERENCES public.kpp_credit_notes(id),
  reason text NOT NULL,
  restock_items boolean NOT NULL DEFAULT true,
  refund_amount_inr numeric(14,2) NOT NULL CHECK (refund_amount_inr >= 0),
  refund_method text NOT NULL DEFAULT 'bank_transfer',
  status text NOT NULL DEFAULT 'refunded' CHECK (status IN ('requested', 'approved', 'received', 'refunded', 'rejected')),
  items_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  processed_by uuid REFERENCES public.kpp_users(id),
  processed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpp_idempotency_keys (
  key text PRIMARY KEY,
  scope text NOT NULL,
  request_hash text NOT NULL,
  response_status int NOT NULL,
  response_body jsonb NOT NULL,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + INTERVAL '48 hours')
);

-- ----------------------------------------------------------------------------
-- 4. Accounting Journal Entries & Monthly Closing Carryover Snapshots
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.kpp_journal_seq START WITH 1001 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.kpp_journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_number text UNIQUE NOT NULL,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  period_month text NOT NULL CHECK (period_month ~ '^[0-9]{4}-[0-9]{2}$'),
  source_type text NOT NULL,
  source_id uuid,
  description text NOT NULL,
  is_reversal boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.kpp_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_journal_period ON public.kpp_journal_entries(period_month, entry_date DESC);

CREATE TABLE IF NOT EXISTS public.kpp_journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id uuid NOT NULL REFERENCES public.kpp_journal_entries(id) ON DELETE CASCADE,
  account_code text NOT NULL,
  account_name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  debit_inr numeric(14,2) NOT NULL DEFAULT 0 CHECK (debit_inr >= 0),
  credit_inr numeric(14,2) NOT NULL DEFAULT 0 CHECK (credit_inr >= 0),
  notes text,
  CHECK (NOT (debit_inr > 0 AND credit_inr > 0))
);

CREATE TABLE IF NOT EXISTS public.kpp_monthly_closes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_month text UNIQUE NOT NULL CHECK (period_month ~ '^[0-9]{4}-[0-9]{2}$'),
  status text NOT NULL DEFAULT 'closed' CHECK (status IN ('open', 'closed')),
  opening_raw_qty_grams numeric(14,2) NOT NULL DEFAULT 0,
  opening_raw_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  raw_purchased_qty_grams numeric(14,2) NOT NULL DEFAULT 0,
  raw_purchased_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  raw_issued_qty_grams numeric(14,2) NOT NULL DEFAULT 0,
  raw_consumed_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  closing_raw_qty_grams numeric(14,2) NOT NULL DEFAULT 0,
  closing_raw_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  opening_finished_units int NOT NULL DEFAULT 0,
  opening_finished_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  units_produced int NOT NULL DEFAULT 0,
  units_sold_online int NOT NULL DEFAULT 0,
  units_sold_pos int NOT NULL DEFAULT 0,
  units_returned int NOT NULL DEFAULT 0,
  closing_finished_units int NOT NULL DEFAULT 0,
  closing_finished_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  gross_sales_inr numeric(14,2) NOT NULL DEFAULT 0,
  discounts_inr numeric(14,2) NOT NULL DEFAULT 0,
  taxable_sales_inr numeric(14,2) NOT NULL DEFAULT 0,
  cgst_collected_inr numeric(14,2) NOT NULL DEFAULT 0,
  sgst_collected_inr numeric(14,2) NOT NULL DEFAULT 0,
  igst_collected_inr numeric(14,2) NOT NULL DEFAULT 0,
  returns_value_inr numeric(14,2) NOT NULL DEFAULT 0,
  labor_accrued_inr numeric(14,2) NOT NULL DEFAULT 0,
  labor_paid_inr numeric(14,2) NOT NULL DEFAULT 0,
  cogs_inr numeric(14,2) NOT NULL DEFAULT 0,
  net_profit_inr numeric(14,2) NOT NULL DEFAULT 0,
  profit_formula_notes text NOT NULL DEFAULT 'Net Profit = (Taxable Sales - Returns) - COGS (allocated material + accrued production labor for sold/valued output). Raw material purchases remain Inventory Asset until consumed.',
  snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  closed_by uuid REFERENCES public.kpp_users(id),
  closed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. Privacy-Conscious Session Activity & Audit Logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpp_activity_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token_hash text UNIQUE NOT NULL,
  actor_type text NOT NULL DEFAULT 'anonymous' CHECK (actor_type IN ('anonymous', 'customer', 'admin')),
  user_id uuid REFERENCES public.kpp_users(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  duration_seconds int NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  page_views int NOT NULL DEFAULT 1 CHECK (page_views >= 1),
  expires_at timestamptz NOT NULL DEFAULT (now() + INTERVAL '30 days')
);

CREATE INDEX IF NOT EXISTS idx_kpp_activity_sessions_last_seen ON public.kpp_activity_sessions(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_kpp_activity_sessions_expires ON public.kpp_activity_sessions(expires_at);

CREATE TABLE IF NOT EXISTS public.kpp_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.kpp_users(id),
  actor_email text,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_audit_logs_created ON public.kpp_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kpp_audit_logs_entity ON public.kpp_audit_logs(entity_type, entity_id);


-- 3. Transactional Utility Functions & RPCs
-- ----------------------------------------------------------------------------

-- Atomic numeric SKU generator (prevents concurrent duplicate SKUs)
CREATE OR REPLACE FUNCTION public.kpp_next_sku()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_candidate text;
BEGIN
  LOOP
    v_candidate := nextval('public.kpp_product_sku_seq')::text;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.kpp_products WHERE sku = v_candidate);
  END LOOP;
  RETURN v_candidate;
END;
$$;

-- Indian Fiscal Year helper (April-March, e.g. '2026-27')
CREATE OR REPLACE FUNCTION public.kpp_fiscal_year(p_date date DEFAULT CURRENT_DATE)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_yr int := EXTRACT(YEAR FROM p_date)::int;
  v_mo int := EXTRACT(MONTH FROM p_date)::int;
  v_start int;
BEGIN
  IF v_mo >= 4 THEN
    v_start := v_yr;
  ELSE
    v_start := v_yr - 1;
  END IF;
  RETURN v_start::text || '-' || right((v_start + 1)::text, 2);
END;
$$;

-- Atomic Sequential Invoice Number Generator
CREATE OR REPLACE FUNCTION public.kpp_next_invoice_number(
  p_series_code text,
  p_invoice_date date DEFAULT CURRENT_DATE
)
RETURNS TABLE(bill_no text, fiscal_year text, sequence_no int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fy text;
  v_seq int;
  v_series text := upper(coalesce(nullif(trim(p_series_code), ''), 'POS'));
BEGIN
  v_fy := public.kpp_fiscal_year(p_invoice_date);

  INSERT INTO public.kpp_invoice_sequences (series_code, fiscal_year, last_number)
  VALUES (v_series, v_fy, 0)
  ON CONFLICT (series_code, fiscal_year) DO NOTHING;

  SELECT last_number + 1
  INTO v_seq
  FROM public.kpp_invoice_sequences
  WHERE series_code = v_series AND fiscal_year = v_fy
  FOR UPDATE;

  UPDATE public.kpp_invoice_sequences
  SET last_number = v_seq, updated_at = now()
  WHERE series_code = v_series AND fiscal_year = v_fy;

  bill_no := 'KPP/' || v_fy || '/' || v_series || '/' || lpad(v_seq::text, 5, '0');
  fiscal_year := v_fy;
  sequence_no := v_seq;
  RETURN NEXT;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Transactional Checkout / POS Sale + Invoice + Stock + Journal RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.kpp_create_sale_transaction(
  p_channel text,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_customer_gstin text,
  p_billing_address text,
  p_shipping_address jsonb,
  p_place_of_supply_state text,
  p_place_of_supply_code text,
  p_payment_method text,
  p_payment_ref text,
  p_items jsonb,
  p_actor_user_id uuid,
  p_idempotency_key text DEFAULT NULL,
  p_invoice_date date DEFAULT CURRENT_DATE,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing jsonb;
  v_biz public.kpp_business_settings%ROWTYPE;
  v_is_inter boolean;
  v_tax_mode text;
  v_order_id uuid;
  v_order_no text;
  v_invoice_id uuid;
  v_bill record;
  v_item jsonb;
  v_prod public.kpp_products%ROWTYPE;
  v_qty int;
  v_unit_price numeric(12,2);
  v_line_disc numeric(12,2);
  v_line_taxable numeric(14,2);
  v_rule public.kpp_gst_rules%ROWTYPE;
  v_gst_rate numeric(5,2);
  v_cgst numeric(14,2);
  v_sgst numeric(14,2);
  v_igst numeric(14,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_total_disc numeric(14,2) := 0;
  v_total_taxable numeric(14,2) := 0;
  v_total_cgst numeric(14,2) := 0;
  v_total_sgst numeric(14,2) := 0;
  v_total_igst numeric(14,2) := 0;
  v_grand_total numeric(14,2) := 0;
  v_total_cogs numeric(14,2) := 0;
  v_journal_id uuid;
  v_journal_no text;
  v_period text := to_char(p_invoice_date, 'YYYY-MM');
  v_closed boolean;
  v_result jsonb;
BEGIN
  IF p_channel NOT IN ('online', 'pos') THEN
    RAISE EXCEPTION 'Invalid sales channel: %', p_channel;
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Sale must contain at least one line item.';
  END IF;

  -- Idempotency check
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT response_body INTO v_existing
    FROM public.kpp_idempotency_keys
    WHERE key = p_idempotency_key AND expires_at > now();
    IF v_existing IS NOT NULL THEN
      RETURN v_existing;
    END IF;
  END IF;

  -- Prevent posting into a closed accounting period
  SELECT EXISTS (
    SELECT 1 FROM public.kpp_monthly_closes WHERE period_month = v_period AND status = 'closed'
  ) INTO v_closed;
  IF v_closed THEN
    RAISE EXCEPTION 'Accounting period % is closed. Post transactions in an open period.', v_period;
  END IF;

  SELECT * INTO v_biz FROM public.kpp_business_settings WHERE id = 'default';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business settings are not configured.';
  END IF;

  -- Determine intra-state vs inter-state GST jurisdiction
  v_is_inter := false;
  IF nullif(trim(coalesce(p_place_of_supply_code, '')), '') IS NOT NULL THEN
    v_is_inter := trim(p_place_of_supply_code) <> trim(v_biz.state_code);
  ELSIF nullif(trim(coalesce(p_place_of_supply_state, '')), '') IS NOT NULL THEN
    v_is_inter := lower(trim(p_place_of_supply_state)) <> lower(trim(v_biz.state));
  END IF;
  v_tax_mode := CASE WHEN v_is_inter THEN 'inter' ELSE 'intra' END;

  -- Create order header
  v_order_no := 'KPP-ORD-' || lpad(nextval('public.kpp_order_seq')::text, 6, '0');
  INSERT INTO public.kpp_orders (
    order_number, customer_id, channel, status, payment_status, payment_method,
    shipping_address, billing_address, place_of_supply_state, place_of_supply_code, notes
  ) VALUES (
    v_order_no,
    p_customer_id,
    p_channel,
    CASE WHEN p_channel = 'pos' THEN 'delivered' ELSE 'confirmed' END,
    CASE WHEN coalesce(p_payment_method, '') = 'cod' THEN 'pending' ELSE 'paid' END,
    p_payment_method,
    p_shipping_address,
    jsonb_build_object('address', p_billing_address, 'gstin', p_customer_gstin),
    coalesce(nullif(trim(p_place_of_supply_state), ''), v_biz.state),
    coalesce(nullif(trim(p_place_of_supply_code), ''), v_biz.state_code),
    p_notes
  ) RETURNING id INTO v_order_id;

  -- Generate sequential invoice number
  SELECT * INTO v_bill FROM public.kpp_next_invoice_number(
    CASE WHEN p_channel = 'pos' THEN v_biz.invoice_series_pos ELSE v_biz.invoice_series_online END,
    p_invoice_date
  );

  INSERT INTO public.kpp_invoices (
    bill_no, invoice_date, fiscal_year, series_code, sequence_no, channel,
    order_id, customer_id, customer_name, customer_email, customer_phone, customer_gstin,
    billing_address, place_of_supply_state, place_of_supply_code, tax_mode,
    payment_method, payment_status, status, seller_snapshot, created_by
  ) VALUES (
    v_bill.bill_no, p_invoice_date, v_bill.fiscal_year,
    CASE WHEN p_channel = 'pos' THEN v_biz.invoice_series_pos ELSE v_biz.invoice_series_online END,
    v_bill.sequence_no, p_channel,
    v_order_id, p_customer_id, coalesce(nullif(trim(p_customer_name), ''), 'Walk-in Customer'),
    p_customer_email, p_customer_phone, p_customer_gstin, p_billing_address,
    coalesce(nullif(trim(p_place_of_supply_state), ''), v_biz.state),
    coalesce(nullif(trim(p_place_of_supply_code), ''), v_biz.state_code),
    v_tax_mode, p_payment_method,
    CASE WHEN coalesce(p_payment_method, '') = 'cod' THEN 'pending' ELSE 'paid' END,
    'issued',
    to_jsonb(v_biz),
    p_actor_user_id
  ) RETURNING id INTO v_invoice_id;

  -- Lock products in deterministic ID order to prevent deadlocks & overselling
  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items) AS value ORDER BY (value->>'product_id')
  LOOP
    v_qty := (v_item->>'quantity')::int;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item quantity: %', v_item->>'quantity';
    END IF;

    SELECT * INTO v_prod
    FROM public.kpp_products
    WHERE id = (v_item->>'product_id')::uuid
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
    END IF;
    IF v_prod.is_archived THEN
      RAISE EXCEPTION 'Product % (%) is archived.', v_prod.name, v_prod.sku;
    END IF;
    IF p_channel = 'online' AND NOT v_prod.is_published THEN
      RAISE EXCEPTION 'Product % (%) is not published for online purchase.', v_prod.name, v_prod.sku;
    END IF;
    IF (v_prod.stock_count - v_prod.reserved_count) < v_qty OR v_prod.is_out_of_stock THEN
      RAISE EXCEPTION 'Insufficient stock for % (SKU #%). Available: %, Requested: %',
        v_prod.name, v_prod.sku, GREATEST(0, v_prod.stock_count - v_prod.reserved_count), v_qty;
    END IF;

    -- Use authoritative DB selling price unless POS explicitly overrides with a valid discount
    v_unit_price := coalesce(NULLIF((v_item->>'unit_price_override')::numeric, NULL), v_prod.price_inr);
    v_line_disc := coalesce((v_item->>'discount_inr')::numeric, 0);
    v_line_taxable := GREATEST(0, (v_unit_price * v_qty) - v_line_disc);

    -- Lookup active GST rule for product tax classification & unit price slab
    SELECT * INTO v_rule
    FROM public.kpp_gst_rules r
    WHERE r.is_active = true
      AND r.tax_classification = v_prod.tax_classification
      AND r.effective_from <= p_invoice_date
      AND (r.effective_to IS NULL OR r.effective_to >= p_invoice_date)
      AND v_unit_price >= r.min_unit_price_inr
      AND (r.max_unit_price_inr IS NULL OR v_unit_price <= r.max_unit_price_inr)
    ORDER BY r.effective_from DESC, r.min_unit_price_inr DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No active GST rule configured for classification "%" at unit price INR % on %. Configure GST rules before billing.',
        v_prod.tax_classification, v_unit_price, p_invoice_date;
    END IF;

    v_gst_rate := v_rule.gst_rate_pct;
    IF v_is_inter THEN
      v_igst := round(v_line_taxable * v_gst_rate / 100.0, 2);
      v_cgst := 0;
      v_sgst := 0;
    ELSE
      v_cgst := round(v_line_taxable * (v_gst_rate / 2.0) / 100.0, 2);
      v_sgst := round(v_line_taxable * (v_gst_rate / 2.0) / 100.0, 2);
      v_igst := 0;
    END IF;
    v_line_total := v_line_taxable + v_cgst + v_sgst + v_igst;

    -- Deduct stock & record movement
    UPDATE public.kpp_products
    SET stock_count = stock_count - v_qty,
        is_out_of_stock = CASE WHEN (stock_count - v_qty) <= 0 THEN true ELSE is_out_of_stock END,
        updated_at = now()
    WHERE id = v_prod.id;

    INSERT INTO public.kpp_stock_movements (
      product_id, movement_type, quantity_delta, unit_cost_inr,
      reference_type, reference_id, notes, created_by
    ) VALUES (
      v_prod.id,
      CASE WHEN p_channel = 'pos' THEN 'pos_sale' ELSE 'online_sale' END,
      -v_qty,
      v_prod.cost_price_inr,
      'invoice',
      v_invoice_id,
      'Sale ' || v_bill.bill_no,
      p_actor_user_id
    );

    INSERT INTO public.kpp_order_items (
      order_id, product_id, sku, product_name, hsn_code, tax_classification,
      quantity, unit_mrp_inr, unit_price_inr, unit_cost_inr, discount_inr,
      taxable_value_inr, gst_rate_pct, tax_amount_inr, line_total_inr
    ) VALUES (
      v_order_id, v_prod.id, v_prod.sku, v_prod.name, v_rule.hsn_code, v_prod.tax_classification,
      v_qty, v_prod.mrp_inr, v_unit_price, v_prod.cost_price_inr, v_line_disc,
      v_line_taxable, v_gst_rate, (v_cgst + v_sgst + v_igst), v_line_total
    );

    INSERT INTO public.kpp_invoice_lines (
      invoice_id, product_id, sku, description, hsn_code, tax_classification,
      quantity, unit_rate_inr, discount_inr, taxable_value_inr, gst_rate_pct,
      cgst_rate_pct, cgst_amount_inr, sgst_rate_pct, sgst_amount_inr,
      igst_rate_pct, igst_amount_inr, line_total_inr, tax_rule_id, tax_rule_snapshot
    ) VALUES (
      v_invoice_id, v_prod.id, v_prod.sku, v_prod.name, v_rule.hsn_code, v_prod.tax_classification,
      v_qty, v_unit_price, v_line_disc, v_line_taxable, v_gst_rate,
      CASE WHEN v_is_inter THEN 0 ELSE v_gst_rate / 2.0 END, v_cgst,
      CASE WHEN v_is_inter THEN 0 ELSE v_gst_rate / 2.0 END, v_sgst,
      CASE WHEN v_is_inter THEN v_gst_rate ELSE 0 END, v_igst,
      v_line_total, v_rule.id, to_jsonb(v_rule)
    );

    v_subtotal := v_subtotal + (v_unit_price * v_qty);
    v_total_disc := v_total_disc + v_line_disc;
    v_total_taxable := v_total_taxable + v_line_taxable;
    v_total_cgst := v_total_cgst + v_cgst;
    v_total_sgst := v_total_sgst + v_sgst;
    v_total_igst := v_total_igst + v_igst;
    v_grand_total := v_grand_total + v_line_total;
    v_total_cogs := v_total_cogs + (v_prod.cost_price_inr * v_qty);
  END LOOP;

  -- Update order & invoice totals
  UPDATE public.kpp_orders
  SET subtotal_inr = v_subtotal,
      discount_inr = v_total_disc,
      tax_inr = v_total_cgst + v_total_sgst + v_total_igst,
      total_inr = v_grand_total,
      updated_at = now()
  WHERE id = v_order_id;

  UPDATE public.kpp_invoices
  SET subtotal_inr = v_subtotal,
      discount_inr = v_total_disc,
      taxable_value_inr = v_total_taxable,
      cgst_inr = v_total_cgst,
      sgst_inr = v_total_sgst,
      igst_inr = v_total_igst,
      total_inr = v_grand_total,
      tax_snapshot = jsonb_build_object(
        'tax_mode', v_tax_mode,
        'place_of_supply_state', coalesce(nullif(trim(p_place_of_supply_state), ''), v_biz.state),
        'place_of_supply_code', coalesce(nullif(trim(p_place_of_supply_code), ''), v_biz.state_code),
        'cgst_inr', v_total_cgst,
        'sgst_inr', v_total_sgst,
        'igst_inr', v_total_igst
      )
  WHERE id = v_invoice_id;

  -- Record Payment
  INSERT INTO public.kpp_payments (
    order_id, invoice_id, channel, payment_method, provider_ref, amount_inr, status, created_by
  ) VALUES (
    v_order_id, v_invoice_id, p_channel,
    coalesce(nullif(trim(p_payment_method), ''), 'cash'),
    p_payment_ref, v_grand_total,
    CASE WHEN coalesce(p_payment_method, '') = 'cod' THEN 'pending' ELSE 'captured' END,
    p_actor_user_id
  );

  -- Record Balanced Accounting Journal Entry
  v_journal_no := 'JE-' || lpad(nextval('public.kpp_journal_seq')::text, 6, '0');
  INSERT INTO public.kpp_journal_entries (
    entry_number, entry_date, period_month, source_type, source_id, description, created_by
  ) VALUES (
    v_journal_no, p_invoice_date, v_period, p_channel || '_sale', v_invoice_id,
    'Sale Invoice ' || v_bill.bill_no || ' (' || upper(p_channel) || ')', p_actor_user_id
  ) RETURNING id INTO v_journal_id;

  INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
  VALUES
    (v_journal_id, CASE WHEN coalesce(p_payment_method,'') = 'cod' THEN '1100' ELSE '1010' END,
     CASE WHEN coalesce(p_payment_method,'') = 'cod' THEN 'Accounts Receivable (COD)' ELSE 'Cash / Bank Clearing' END,
     'asset', v_grand_total, 0),
    (v_journal_id, CASE WHEN p_channel = 'pos' THEN '4020' ELSE '4010' END,
     CASE WHEN p_channel = 'pos' THEN 'POS Retail Sales' ELSE 'Online Store Sales' END,
     'revenue', 0, v_total_taxable);

  IF v_total_cgst > 0 THEN
    INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
    VALUES (v_journal_id, '2110', 'CGST Payable', 'liability', 0, v_total_cgst);
  END IF;
  IF v_total_sgst > 0 THEN
    INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
    VALUES (v_journal_id, '2120', 'SGST Payable', 'liability', 0, v_total_sgst);
  END IF;
  IF v_total_igst > 0 THEN
    INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
    VALUES (v_journal_id, '2130', 'IGST Payable', 'liability', 0, v_total_igst);
  END IF;
  IF v_total_cogs > 0 THEN
    INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
    VALUES
      (v_journal_id, '5010', 'Cost of Goods Sold', 'expense', v_total_cogs, 0),
      (v_journal_id, '1300', 'Finished Goods Inventory', 'asset', 0, v_total_cogs);
  END IF;

  -- Audit log
  INSERT INTO public.kpp_audit_logs (
    actor_user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    p_actor_user_id, 'sale.created', 'invoice', v_invoice_id::text,
    jsonb_build_object('bill_no', v_bill.bill_no, 'order_number', v_order_no, 'channel', p_channel, 'total_inr', v_grand_total)
  );

  v_result := jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_no,
    'invoice_id', v_invoice_id,
    'bill_no', v_bill.bill_no,
    'subtotal_inr', v_subtotal,
    'discount_inr', v_total_disc,
    'taxable_value_inr', v_total_taxable,
    'cgst_inr', v_total_cgst,
    'sgst_inr', v_total_sgst,
    'igst_inr', v_total_igst,
    'total_inr', v_grand_total
  );

  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    INSERT INTO public.kpp_idempotency_keys (key, scope, request_hash, response_status, response_body, created_by)
    VALUES (p_idempotency_key, p_channel || '_sale', md5(p_items::text), 200, v_result, p_actor_user_id)
    ON CONFLICT (key) DO NOTHING;
  END IF;

  RETURN v_result;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Transactional Raw Material Issue to Work Order
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.kpp_issue_raw_material(
  p_work_order_id uuid,
  p_batch_id uuid,
  p_issued_qty_grams numeric,
  p_issued_date date,
  p_notes text,
  p_actor_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wo public.kpp_work_orders%ROWTYPE;
  v_batch public.kpp_raw_material_batches%ROWTYPE;
  v_issue_cost numeric(14,2);
  v_issue_id uuid;
BEGIN
  IF p_issued_qty_grams IS NULL OR p_issued_qty_grams <= 0 THEN
    RAISE EXCEPTION 'Issued quantity must be greater than 0 grams.';
  END IF;

  SELECT * INTO v_wo FROM public.kpp_work_orders WHERE id = p_work_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Work order not found.'; END IF;
  IF v_wo.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot issue material to a % work order.', v_wo.status;
  END IF;

  SELECT * INTO v_batch FROM public.kpp_raw_material_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Raw material batch not found.'; END IF;
  IF v_batch.available_qty_grams < p_issued_qty_grams THEN
    RAISE EXCEPTION 'Insufficient batch stock for %. Available: % g, Requested: % g',
      v_batch.batch_number, v_batch.available_qty_grams, p_issued_qty_grams;
  END IF;

  v_issue_cost := round(p_issued_qty_grams * v_batch.unit_cost_per_gram_inr, 2);

  UPDATE public.kpp_raw_material_batches
  SET available_qty_grams = available_qty_grams - p_issued_qty_grams
  WHERE id = v_batch.id;

  INSERT INTO public.kpp_material_issues (
    work_order_id, batch_id, material_type_id, issued_qty_grams,
    unit_cost_per_gram_inr, total_cost_inr, issued_date, notes, issued_by
  ) VALUES (
    v_wo.id, v_batch.id, v_batch.material_type_id, p_issued_qty_grams,
    v_batch.unit_cost_per_gram_inr, v_issue_cost, coalesce(p_issued_date, CURRENT_DATE), p_notes, p_actor_user_id
  ) RETURNING id INTO v_issue_id;

  INSERT INTO public.kpp_raw_material_movements (
    batch_id, material_type_id, movement_type, quantity_delta_grams,
    unit_cost_per_gram_inr, value_delta_inr, reference_type, reference_id, notes, created_by
  ) VALUES (
    v_batch.id, v_batch.material_type_id, 'work_order_issue', -p_issued_qty_grams,
    v_batch.unit_cost_per_gram_inr, -v_issue_cost, 'work_order', v_wo.id,
    'Issued to ' || v_wo.work_order_number, p_actor_user_id
  );

  UPDATE public.kpp_work_orders
  SET total_issued_grams = total_issued_grams + p_issued_qty_grams,
      total_issued_cost_inr = total_issued_cost_inr + v_issue_cost,
      status = CASE WHEN status = 'draft' THEN 'issued' ELSE 'in_progress' END,
      updated_at = now()
  WHERE id = v_wo.id;

  INSERT INTO public.kpp_audit_logs (
    actor_user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    p_actor_user_id, 'material.issued', 'work_order', v_wo.id::text,
    jsonb_build_object('issue_id', v_issue_id, 'batch_number', v_batch.batch_number, 'qty_grams', p_issued_qty_grams, 'cost_inr', v_issue_cost)
  );

  RETURN jsonb_build_object('issue_id', v_issue_id, 'work_order_number', v_wo.work_order_number, 'issued_cost_inr', v_issue_cost);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Transactional Production Receipt, Weight Reconciliation & Wage Accrual
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.kpp_record_production_receipt(
  p_work_order_id uuid,
  p_product_id uuid,
  p_finished_units int,
  p_accepted_units int,
  p_finished_weight_grams numeric,
  p_wastage_grams numeric,
  p_usable_leftover_grams numeric,
  p_returned_to_batch_id uuid,
  p_quality_status text,
  p_agreed_labor_rate_inr numeric,
  p_discrepancy_reason text,
  p_approve_discrepancy boolean,
  p_mark_completed boolean,
  p_received_date date,
  p_notes text,
  p_actor_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wo public.kpp_work_orders%ROWTYPE;
  v_prod public.kpp_products%ROWTYPE;
  v_biz public.kpp_business_settings%ROWTYPE;
  v_remaining_issued numeric(14,2);
  v_accounted numeric(14,2);
  v_discrepancy numeric(14,2);
  v_discrepancy_pct numeric(7,3);
  v_exceeded boolean := false;
  v_labor_earned numeric(14,2);
  v_mat_cost numeric(14,2);
  v_unit_cost numeric(12,2);
  v_receipt_no text;
  v_receipt_id uuid;
  v_ret_batch public.kpp_raw_material_batches%ROWTYPE;
  v_journal_id uuid;
  v_journal_no text;
  v_period text := to_char(coalesce(p_received_date, CURRENT_DATE), 'YYYY-MM');
BEGIN
  SELECT * INTO v_wo FROM public.kpp_work_orders WHERE id = p_work_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Work order not found.'; END IF;

  SELECT * INTO v_prod FROM public.kpp_products WHERE id = coalesce(p_product_id, v_wo.product_id) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Target finished-goods SKU product not found.'; END IF;

  SELECT * INTO v_biz FROM public.kpp_business_settings WHERE id = 'default';

  v_remaining_issued := GREATEST(0, v_wo.total_issued_grams - (v_wo.total_finished_grams + v_wo.total_wastage_grams + v_wo.total_returned_leftover_grams));
  v_accounted := coalesce(p_finished_weight_grams, 0) + coalesce(p_wastage_grams, 0) + coalesce(p_usable_leftover_grams, 0);
  v_discrepancy := round(v_remaining_issued - v_accounted, 2);

  IF v_remaining_issued > 0 THEN
    v_discrepancy_pct := round((abs(v_discrepancy) / v_remaining_issued) * 100.0, 3);
  ELSE
    v_discrepancy_pct := 0;
  END IF;

  v_exceeded := v_discrepancy_pct > coalesce(v_biz.wastage_tolerance_pct, 3.50) AND abs(v_discrepancy) > 5;
  IF v_exceeded THEN
    IF nullif(trim(coalesce(p_discrepancy_reason, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Unexplained material discrepancy (% g / %%%) exceeds configured tolerance (%%%). Provide discrepancy reason.',
        v_discrepancy, v_discrepancy_pct, v_biz.wastage_tolerance_pct;
    END IF;
    IF NOT coalesce(p_approve_discrepancy, false) THEN
      RAISE EXCEPTION 'Discrepancy exceeds tolerance (%%%) and requires authorized manager approval.', v_biz.wastage_tolerance_pct;
    END IF;
  END IF;

  -- Return usable leftover material back to batch stock if applicable
  IF coalesce(p_usable_leftover_grams, 0) > 0 THEN
    IF p_returned_to_batch_id IS NULL THEN
      SELECT batch_id INTO p_returned_to_batch_id
      FROM public.kpp_material_issues WHERE work_order_id = v_wo.id ORDER BY created_at DESC LIMIT 1;
    END IF;
    IF p_returned_to_batch_id IS NOT NULL THEN
      SELECT * INTO v_ret_batch FROM public.kpp_raw_material_batches WHERE id = p_returned_to_batch_id FOR UPDATE;
      IF FOUND THEN
        UPDATE public.kpp_raw_material_batches
        SET available_qty_grams = LEAST(received_qty_grams, available_qty_grams + p_usable_leftover_grams)
        WHERE id = v_ret_batch.id;

        INSERT INTO public.kpp_raw_material_movements (
          batch_id, material_type_id, movement_type, quantity_delta_grams,
          unit_cost_per_gram_inr, value_delta_inr, reference_type, reference_id, notes, created_by
        ) VALUES (
          v_ret_batch.id, v_ret_batch.material_type_id, 'work_order_return', p_usable_leftover_grams,
          v_ret_batch.unit_cost_per_gram_inr, round(p_usable_leftover_grams * v_ret_batch.unit_cost_per_gram_inr, 2),
          'work_order', v_wo.id, 'Usable leftover returned from ' || v_wo.work_order_number, p_actor_user_id
        );
      END IF;
    END IF;
  END IF;

  v_labor_earned := round(p_accepted_units * coalesce(p_agreed_labor_rate_inr, v_wo.agreed_rate_per_unit_inr), 2);
  v_mat_cost := CASE
    WHEN v_wo.total_issued_grams > 0 THEN round(v_wo.total_issued_cost_inr * LEAST(1.0, (coalesce(p_finished_weight_grams, 0) + coalesce(p_wastage_grams, 0)) / v_wo.total_issued_grams), 2)
    ELSE 0
  END;
  v_unit_cost := CASE WHEN p_accepted_units > 0 THEN round((v_mat_cost + v_labor_earned) / p_accepted_units, 2) ELSE 0 END;

  v_receipt_no := 'PR-' || lpad(nextval('public.kpp_prod_receipt_seq')::text, 6, '0');
  INSERT INTO public.kpp_production_receipts (
    receipt_number, work_order_id, worker_id, product_id,
    finished_units, accepted_units, finished_weight_grams, wastage_grams, usable_leftover_grams,
    returned_to_batch_id, unexplained_discrepancy_grams, discrepancy_pct, exceeded_tolerance,
    discrepancy_reason, discrepancy_approved_by, discrepancy_approved_at,
    quality_status, agreed_labor_rate_inr, total_labor_earned_inr,
    material_cost_allocated_inr, unit_production_cost_inr, received_date, notes, received_by
  ) VALUES (
    v_receipt_no, v_wo.id, v_wo.worker_id, v_prod.id,
    p_finished_units, p_accepted_units, p_finished_weight_grams, p_wastage_grams, p_usable_leftover_grams,
    p_returned_to_batch_id, v_discrepancy, v_discrepancy_pct, v_exceeded,
    p_discrepancy_reason, CASE WHEN v_exceeded THEN p_actor_user_id ELSE NULL END, CASE WHEN v_exceeded THEN now() ELSE NULL END,
    coalesce(p_quality_status, 'accepted'), coalesce(p_agreed_labor_rate_inr, v_wo.agreed_rate_per_unit_inr),
    v_labor_earned, v_mat_cost, v_unit_cost, coalesce(p_received_date, CURRENT_DATE), p_notes, p_actor_user_id
  ) RETURNING id INTO v_receipt_id;

  -- Add accepted finished units to SKU stock & record stock movement
  IF p_accepted_units > 0 THEN
    UPDATE public.kpp_products
    SET stock_count = stock_count + p_accepted_units,
        is_out_of_stock = false,
        cost_price_inr = CASE WHEN v_unit_cost > 0 THEN v_unit_cost ELSE cost_price_inr END,
        updated_at = now()
    WHERE id = v_prod.id;

    INSERT INTO public.kpp_stock_movements (
      product_id, movement_type, quantity_delta, unit_cost_inr,
      reference_type, reference_id, notes, created_by
    ) VALUES (
      v_prod.id, 'production_receipt', p_accepted_units, v_unit_cost,
      'production_receipt', v_receipt_id, 'Receipt ' || v_receipt_no || ' from ' || v_wo.work_order_number, p_actor_user_id
    );
  END IF;

  -- Credit worker earnings ledger (kept distinct from wage payments)
  IF v_labor_earned > 0 THEN
    INSERT INTO public.kpp_worker_ledger (
      worker_id, entry_type, direction, amount_inr, work_order_id, production_receipt_id, entry_date, notes, created_by
    ) VALUES (
      v_wo.worker_id, 'wage_accrual', 'credit', v_labor_earned, v_wo.id, v_receipt_id,
      coalesce(p_received_date, CURRENT_DATE), 'Wage accrued for ' || p_accepted_units || ' units (' || v_receipt_no || ')', p_actor_user_id
    );
  END IF;

  -- Update work order totals
  UPDATE public.kpp_work_orders
  SET total_received_units = total_received_units + p_accepted_units,
      total_finished_grams = total_finished_grams + coalesce(p_finished_weight_grams, 0),
      total_wastage_grams = total_wastage_grams + coalesce(p_wastage_grams, 0),
      total_returned_leftover_grams = total_returned_leftover_grams + coalesce(p_usable_leftover_grams, 0),
      total_discrepancy_grams = total_discrepancy_grams + v_discrepancy,
      status = CASE
        WHEN coalesce(p_mark_completed, false) OR (total_received_units + p_accepted_units) >= expected_units THEN 'completed'
        ELSE 'partially_received'
      END,
      updated_at = now()
  WHERE id = v_wo.id;

  -- Journal Entry for Finished Goods Capitalization (Raw Material WIP + Wage Liability -> Finished Goods)
  IF (v_mat_cost + v_labor_earned) > 0 THEN
    v_journal_no := 'JE-' || lpad(nextval('public.kpp_journal_seq')::text, 6, '0');
    INSERT INTO public.kpp_journal_entries (
      entry_number, entry_date, period_month, source_type, source_id, description, created_by
    ) VALUES (
      v_journal_no, coalesce(p_received_date, CURRENT_DATE), v_period, 'production_receipt', v_receipt_id,
      'Production Receipt ' || v_receipt_no, p_actor_user_id
    ) RETURNING id INTO v_journal_id;

    INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
    VALUES (v_journal_id, '1300', 'Finished Goods Inventory', 'asset', v_mat_cost + v_labor_earned, 0);

    IF v_mat_cost > 0 THEN
      INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
      VALUES (v_journal_id, '1200', 'Raw Material Inventory', 'asset', 0, v_mat_cost);
    END IF;
    IF v_labor_earned > 0 THEN
      INSERT INTO public.kpp_journal_lines (journal_entry_id, account_code, account_name, account_type, debit_inr, credit_inr)
      VALUES (v_journal_id, '2200', 'Weaver Wages Payable', 'liability', 0, v_labor_earned);
    END IF;
  END IF;

  INSERT INTO public.kpp_audit_logs (
    actor_user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    p_actor_user_id, 'production.receipt_recorded', 'production_receipt', v_receipt_id::text,
    jsonb_build_object('receipt_number', v_receipt_no, 'accepted_units', p_accepted_units, 'discrepancy_grams', v_discrepancy, 'labor_earned_inr', v_labor_earned)
  );

  RETURN jsonb_build_object(
    'receipt_id', v_receipt_id,
    'receipt_number', v_receipt_no,
    'accepted_units', p_accepted_units,
    'discrepancy_grams', v_discrepancy,
    'discrepancy_pct', v_discrepancy_pct,
    'exceeded_tolerance', v_exceeded,
    'labor_earned_inr', v_labor_earned,
    'unit_production_cost_inr', v_unit_cost
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Monthly Period Close & Carryover Snapshot RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.kpp_close_monthly_period(
  p_period_month text,
  p_actor_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start_date date := to_date(p_period_month || '-01', 'YYYY-MM-DD');
  v_end_date date := (v_start_date + INTERVAL '1 month - 1 day')::date;
  v_prev_month text := to_char(v_start_date - INTERVAL '1 month', 'YYYY-MM');
  v_prev public.kpp_monthly_closes%ROWTYPE;
  v_open_raw_qty numeric(14,2) := 0;
  v_open_raw_val numeric(14,2) := 0;
  v_open_fin_units int := 0;
  v_open_fin_val numeric(14,2) := 0;
  v_raw_purch_qty numeric(14,2) := 0;
  v_raw_purch_val numeric(14,2) := 0;
  v_raw_iss_qty numeric(14,2) := 0;
  v_raw_cons_val numeric(14,2) := 0;
  v_units_prod int := 0;
  v_units_online int := 0;
  v_units_pos int := 0;
  v_units_ret int := 0;
  v_gross_sales numeric(14,2) := 0;
  v_discounts numeric(14,2) := 0;
  v_taxable numeric(14,2) := 0;
  v_cgst numeric(14,2) := 0;
  v_sgst numeric(14,2) := 0;
  v_igst numeric(14,2) := 0;
  v_returns_val numeric(14,2) := 0;
  v_labor_accrued numeric(14,2) := 0;
  v_labor_paid numeric(14,2) := 0;
  v_cogs numeric(14,2) := 0;
  v_close_raw_qty numeric(14,2) := 0;
  v_close_raw_val numeric(14,2) := 0;
  v_close_fin_units int := 0;
  v_close_fin_val numeric(14,2) := 0;
  v_net_profit numeric(14,2) := 0;
  v_row public.kpp_monthly_closes%ROWTYPE;
BEGIN
  IF EXISTS (SELECT 1 FROM public.kpp_monthly_closes WHERE period_month = p_period_month AND status = 'closed') THEN
    RAISE EXCEPTION 'Period % is already closed.', p_period_month;
  END IF;

  SELECT * INTO v_prev FROM public.kpp_monthly_closes WHERE period_month = v_prev_month AND status = 'closed';
  IF FOUND THEN
    v_open_raw_qty := v_prev.closing_raw_qty_grams;
    v_open_raw_val := v_prev.closing_raw_value_inr;
    v_open_fin_units := v_prev.closing_finished_units;
    v_open_fin_val := v_prev.closing_finished_value_inr;
  END IF;

  SELECT COALESCE(SUM(quantity_delta_grams),0), COALESCE(SUM(value_delta_inr),0)
  INTO v_raw_purch_qty, v_raw_purch_val
  FROM public.kpp_raw_material_movements
  WHERE movement_type = 'purchase_inward'
    AND created_at::date BETWEEN v_start_date AND v_end_date;

  SELECT COALESCE(SUM(ABS(quantity_delta_grams)),0), COALESCE(SUM(ABS(value_delta_inr)),0)
  INTO v_raw_iss_qty, v_raw_cons_val
  FROM public.kpp_raw_material_movements
  WHERE movement_type = 'work_order_issue'
    AND created_at::date BETWEEN v_start_date AND v_end_date;

  SELECT COALESCE(SUM(accepted_units),0) INTO v_units_prod
  FROM public.kpp_production_receipts
  WHERE received_date BETWEEN v_start_date AND v_end_date;

  SELECT
    COALESCE(SUM(CASE WHEN inv.channel = 'online' THEN il.quantity ELSE 0 END),0),
    COALESCE(SUM(CASE WHEN inv.channel = 'pos' THEN il.quantity ELSE 0 END),0)
  INTO v_units_online, v_units_pos
  FROM public.kpp_invoice_lines il
  JOIN public.kpp_invoices inv ON inv.id = il.invoice_id
  WHERE inv.status <> 'voided' AND inv.invoice_date BETWEEN v_start_date AND v_end_date;

  SELECT
    COALESCE(SUM(subtotal_inr),0),
    COALESCE(SUM(discount_inr),0),
    COALESCE(SUM(taxable_value_inr),0),
    COALESCE(SUM(cgst_inr),0),
    COALESCE(SUM(sgst_inr),0),
    COALESCE(SUM(igst_inr),0)
  INTO v_gross_sales, v_discounts, v_taxable, v_cgst, v_sgst, v_igst
  FROM public.kpp_invoices
  WHERE status <> 'voided' AND invoice_date BETWEEN v_start_date AND v_end_date;

  SELECT COALESCE(SUM(total_inr),0) INTO v_returns_val
  FROM public.kpp_credit_notes
  WHERE status = 'issued' AND issue_date BETWEEN v_start_date AND v_end_date;

  SELECT COALESCE(SUM(quantity_delta),0) INTO v_units_ret
  FROM public.kpp_stock_movements
  WHERE movement_type = 'customer_return' AND created_at::date BETWEEN v_start_date AND v_end_date;

  SELECT
    COALESCE(SUM(CASE WHEN entry_type = 'wage_accrual' THEN amount_inr ELSE 0 END),0),
    COALESCE(SUM(CASE WHEN entry_type IN ('wage_payment','advance_given') THEN amount_inr ELSE 0 END),0)
  INTO v_labor_accrued, v_labor_paid
  FROM public.kpp_worker_ledger
  WHERE entry_date BETWEEN v_start_date AND v_end_date;

  SELECT COALESCE(SUM(ABS(quantity_delta) * unit_cost_inr),0) INTO v_cogs
  FROM public.kpp_stock_movements
  WHERE movement_type IN ('online_sale','pos_sale') AND created_at::date BETWEEN v_start_date AND v_end_date;

  SELECT COALESCE(SUM(available_qty_grams),0), COALESCE(SUM(available_qty_grams * unit_cost_per_gram_inr),0)
  INTO v_close_raw_qty, v_close_raw_val
  FROM public.kpp_raw_material_batches;

  SELECT COALESCE(SUM(stock_count),0), COALESCE(SUM(stock_count * cost_price_inr),0)
  INTO v_close_fin_units, v_close_fin_val
  FROM public.kpp_products WHERE is_archived = false;

  v_net_profit := round((v_taxable - v_returns_val) - v_cogs, 2);

  INSERT INTO public.kpp_monthly_closes (
    period_month, status,
    opening_raw_qty_grams, opening_raw_value_inr,
    raw_purchased_qty_grams, raw_purchased_value_inr,
    raw_issued_qty_grams, raw_consumed_value_inr,
    closing_raw_qty_grams, closing_raw_value_inr,
    opening_finished_units, opening_finished_value_inr,
    units_produced, units_sold_online, units_sold_pos, units_returned,
    closing_finished_units, closing_finished_value_inr,
    gross_sales_inr, discounts_inr, taxable_sales_inr,
    cgst_collected_inr, sgst_collected_inr, igst_collected_inr,
    returns_value_inr, labor_accrued_inr, labor_paid_inr,
    cogs_inr, net_profit_inr, closed_by, closed_at
  ) VALUES (
    p_period_month, 'closed',
    v_open_raw_qty, v_open_raw_val,
    v_raw_purch_qty, v_raw_purch_val,
    v_raw_iss_qty, v_raw_cons_val,
    v_close_raw_qty, v_close_raw_val,
    v_open_fin_units, v_open_fin_val,
    v_units_prod, v_units_online, v_units_pos, v_units_ret,
    v_close_fin_units, v_close_fin_val,
    v_gross_sales, v_discounts, v_taxable,
    v_cgst, v_sgst, v_igst,
    v_returns_val, v_labor_accrued, v_labor_paid,
    v_cogs, v_net_profit, p_actor_user_id, now()
  )
  ON CONFLICT (period_month) DO UPDATE SET
    status = 'closed',
    closing_raw_qty_grams = EXCLUDED.closing_raw_qty_grams,
    closing_raw_value_inr = EXCLUDED.closing_raw_value_inr,
    closing_finished_units = EXCLUDED.closing_finished_units,
    closing_finished_value_inr = EXCLUDED.closing_finished_value_inr,
    gross_sales_inr = EXCLUDED.gross_sales_inr,
    taxable_sales_inr = EXCLUDED.taxable_sales_inr,
    cogs_inr = EXCLUDED.cogs_inr,
    net_profit_inr = EXCLUDED.net_profit_inr,
    closed_by = EXCLUDED.closed_by,
    closed_at = now()
  RETURNING * INTO v_row;

  INSERT INTO public.kpp_audit_logs (
    actor_user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    p_actor_user_id, 'accounting.period_closed', 'monthly_close', p_period_month, to_jsonb(v_row)
  );

  RETURN to_jsonb(v_row);
END;
$$;

-- Session retention cleanup helper
CREATE OR REPLACE FUNCTION public.kpp_cleanup_expired_sessions()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted int;
BEGIN
  DELETE FROM public.kpp_activity_sessions WHERE expires_at < now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;



-- Storefront-friendly order metadata columns (compatible with Guest + OTP Checkout)
ALTER TABLE public.kpp_orders
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS customer_phone text,
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS shipping_address_text text,
  ADD COLUMN IF NOT EXISTS items_json jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_kpp_orders_customer_phone ON public.kpp_orders(customer_phone, placed_at DESC);


-- 1. Raw Material Types & Batches: Color, KG vs Units, Rate per KG/Unit
ALTER TABLE public.kpp_raw_material_types
  ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS unit_type text NOT NULL DEFAULT 'kg',
  ADD COLUMN IF NOT EXISTS default_rate_inr numeric(12,2) NOT NULL DEFAULT 0;

UPDATE public.kpp_raw_material_types
SET unit_type = CASE WHEN unit_of_measure IN ('pieces', 'units') THEN 'units' ELSE 'kg' END
WHERE unit_type IS NULL OR unit_type = '';

ALTER TABLE public.kpp_raw_material_batches
  ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS unit_type text NOT NULL DEFAULT 'kg',
  ADD COLUMN IF NOT EXISTS rate_per_unit_inr numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS received_qty numeric(14,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS available_qty numeric(14,3) NOT NULL DEFAULT 0;

UPDATE public.kpp_raw_material_batches b
SET unit_type = COALESCE(t.unit_type, 'kg'),
    color = COALESCE(NULLIF(b.color, ''), t.color, ''),
    received_qty = CASE WHEN b.received_qty = 0 THEN CASE WHEN COALESCE(t.unit_type, 'kg') = 'units' THEN b.received_qty_grams ELSE b.received_qty_grams / 1000.0 END ELSE b.received_qty END,
    available_qty = CASE WHEN b.available_qty = 0 AND b.available_qty_grams > 0 THEN CASE WHEN COALESCE(t.unit_type, 'kg') = 'units' THEN b.available_qty_grams ELSE b.available_qty_grams / 1000.0 END ELSE b.available_qty END,
    rate_per_unit_inr = CASE WHEN b.rate_per_unit_inr = 0 AND b.received_qty_grams > 0 THEN CASE WHEN COALESCE(t.unit_type, 'kg') = 'units' THEN round(b.purchase_cost_inr / b.received_qty_grams, 2) ELSE round(b.purchase_cost_inr / (b.received_qty_grams / 1000.0), 2) END ELSE b.rate_per_unit_inr END
FROM public.kpp_raw_material_types t
WHERE b.material_type_id = t.id;

-- 2. Worker sequence & mobile search index
CREATE SEQUENCE IF NOT EXISTS public.kpp_worker_code_seq START WITH 101 INCREMENT BY 1;
CREATE INDEX IF NOT EXISTS idx_kpp_workers_phone ON public.kpp_workers(phone);

-- 3. Worker Material Allocations (Tracks exact KG & Units out with each worker per assigned saree)
CREATE TABLE IF NOT EXISTS public.kpp_worker_material_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id uuid NOT NULL REFERENCES public.kpp_work_orders(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.kpp_workers(id) ON DELETE RESTRICT,
  batch_id uuid NOT NULL REFERENCES public.kpp_raw_material_batches(id) ON DELETE RESTRICT,
  material_type_id uuid NOT NULL REFERENCES public.kpp_raw_material_types(id) ON DELETE RESTRICT,
  material_name text NOT NULL,
  color text NOT NULL DEFAULT '',
  unit_type text NOT NULL CHECK (unit_type IN ('kg', 'units')),
  qty_issued numeric(14,3) NOT NULL CHECK (qty_issued > 0),
  qty_consumed numeric(14,3) NOT NULL DEFAULT 0 CHECK (qty_consumed >= 0),
  qty_returned numeric(14,3) NOT NULL DEFAULT 0 CHECK (qty_returned >= 0),
  qty_outstanding numeric(14,3) GENERATED ALWAYS AS (
    GREATEST(0, qty_issued - qty_consumed - qty_returned)
  ) STORED,
  rate_per_unit_inr numeric(12,2) NOT NULL DEFAULT 0,
  total_cost_inr numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpp_worker_alloc_worker ON public.kpp_worker_material_allocations(worker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kpp_worker_alloc_wo ON public.kpp_worker_material_allocations(work_order_id);

-- 4. Relax kpp_production_receipts.product_id to nullable so custom saree names work even without a pre-linked SKU
ALTER TABLE public.kpp_production_receipts ALTER COLUMN product_id DROP NOT NULL;

-- 5. Atomic RPC: Assign Saree + Issue Multiple Raw Materials (KG or Units, Color-aware)
CREATE OR REPLACE FUNCTION public.kpp_assign_saree_and_issue(
  p_worker_id uuid,
  p_saree_name text,
  p_product_id uuid,
  p_expected_units int,
  p_agreed_rate_inr numeric,
  p_items jsonb,
  p_notes text,
  p_actor_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_worker public.kpp_workers%ROWTYPE;
  v_wo_id uuid;
  v_wo_no text;
  v_item jsonb;
  v_mat_id uuid;
  v_req_color text;
  v_req_qty numeric(14,3);
  v_rem_qty numeric(14,3);
  v_batch public.kpp_raw_material_batches%ROWTYPE;
  v_mat public.kpp_raw_material_types%ROWTYPE;
  v_take_qty numeric(14,3);
  v_take_grams numeric(14,2);
  v_take_cost numeric(14,2);
  v_total_grams numeric(14,2) := 0;
  v_total_cost numeric(14,2) := 0;
BEGIN
  SELECT * INTO v_worker FROM public.kpp_workers WHERE id = p_worker_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Worker not found.'; END IF;
  IF nullif(trim(coalesce(p_saree_name, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Please enter the Saree Name.';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Select at least one raw material to give to the worker.';
  END IF;

  v_wo_no := 'WO-' || upper(to_hex(extract(epoch from now())::bigint)) || '-' || lpad((nextval('public.kpp_work_order_seq') % 10000)::text, 4, '0');

  INSERT INTO public.kpp_work_orders (
    work_order_number, worker_id, product_id, design_name,
    expected_units, agreed_rate_per_unit_inr, issued_date, status, notes, created_by
  ) VALUES (
    v_wo_no, p_worker_id, p_product_id, trim(p_saree_name),
    GREATEST(1, coalesce(p_expected_units, 1)), GREATEST(0, coalesce(p_agreed_rate_inr, v_worker.default_wage_per_unit_inr, 0)),
    CURRENT_DATE, 'in_progress', p_notes, p_actor_user_id
  ) RETURNING id INTO v_wo_id;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_mat_id := (v_item->>'material_type_id')::uuid;
    v_req_color := coalesce(trim(v_item->>'color'), '');
    v_req_qty := (v_item->>'qty')::numeric;

    IF v_req_qty IS NULL OR v_req_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity given must be greater than 0.';
    END IF;

    SELECT * INTO v_mat FROM public.kpp_raw_material_types WHERE id = v_mat_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Selected raw material not found in inventory.'; END IF;

    v_rem_qty := v_req_qty;

    -- FIFO consume from matching batches (same material_type_id & color)
    FOR v_batch IN
      SELECT *
      FROM public.kpp_raw_material_batches
      WHERE material_type_id = v_mat_id
        AND lower(trim(coalesce(color, ''))) = lower(v_req_color)
        AND available_qty > 0
      ORDER BY received_date ASC, created_at ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_rem_qty <= 0;
      v_take_qty := LEAST(v_rem_qty, v_batch.available_qty);
      v_take_grams := CASE WHEN v_batch.unit_type = 'units' THEN v_take_qty ELSE round(v_take_qty * 1000.0, 2) END;
      v_take_cost := round(v_take_qty * coalesce(v_batch.rate_per_unit_inr, 0), 2);

      UPDATE public.kpp_raw_material_batches
      SET available_qty = available_qty - v_take_qty,
          available_qty_grams = GREATEST(0, available_qty_grams - v_take_grams)
      WHERE id = v_batch.id;

      INSERT INTO public.kpp_worker_material_allocations (
        work_order_id, worker_id, batch_id, material_type_id,
        material_name, color, unit_type, qty_issued,
        rate_per_unit_inr, total_cost_inr
      ) VALUES (
        v_wo_id, p_worker_id, v_batch.id, v_mat.id,
        v_mat.name, coalesce(NULLIF(v_batch.color, ''), v_req_color), v_batch.unit_type, v_take_qty,
        coalesce(v_batch.rate_per_unit_inr, 0), v_take_cost
      );

      INSERT INTO public.kpp_material_issues (
        work_order_id, batch_id, material_type_id, issued_qty_grams,
        unit_cost_per_gram_inr, total_cost_inr, issued_date, notes, issued_by
      ) VALUES (
        v_wo_id, v_batch.id, v_mat.id, v_take_grams,
        CASE WHEN v_take_grams > 0 THEN round(v_take_cost / v_take_grams, 4) ELSE 0 END,
        v_take_cost, CURRENT_DATE,
        'Assigned for ' || trim(p_saree_name) || CASE WHEN v_req_color <> '' THEN ' (' || v_req_color || ')' ELSE '' END,
        p_actor_user_id
      );

      INSERT INTO public.kpp_raw_material_movements (
        batch_id, material_type_id, movement_type, quantity_delta_grams,
        unit_cost_per_gram_inr, value_delta_inr, reference_type, reference_id, notes, created_by
      ) VALUES (
        v_batch.id, v_mat.id, 'work_order_issue', -v_take_grams,
        CASE WHEN v_take_grams > 0 THEN round(v_take_cost / v_take_grams, 4) ELSE 0 END,
        -v_take_cost, 'work_order', v_wo_id,
        'Issued to ' || v_worker.full_name || ' for ' || trim(p_saree_name), p_actor_user_id
      );

      v_total_grams := v_total_grams + v_take_grams;
      v_total_cost := v_total_cost + v_take_cost;
      v_rem_qty := v_rem_qty - v_take_qty;
    END LOOP;

    IF v_rem_qty > 0.0005 THEN
      RAISE EXCEPTION 'Insufficient store inventory for "%"%. Short by % %.',
        v_mat.name,
        CASE WHEN v_req_color <> '' THEN ' (' || v_req_color || ')' ELSE '' END,
        v_rem_qty,
        v_mat.unit_type;
    END IF;
  END LOOP;

  UPDATE public.kpp_work_orders
  SET total_issued_grams = v_total_grams,
      total_issued_cost_inr = v_total_cost,
      updated_at = now()
  WHERE id = v_wo_id;

  RETURN jsonb_build_object('work_order_id', v_wo_id, 'work_order_number', v_wo_no, 'total_cost_inr', v_total_cost);
END;
$$;

-- 6. Atomic RPC: Receive Finished Saree Inside & Deduct Worker Out Material
CREATE OR REPLACE FUNCTION public.kpp_receive_worker_saree(
  p_work_order_id uuid,
  p_received_units int,
  p_allocations jsonb,
  p_wage_inr numeric,
  p_mark_completed boolean,
  p_notes text,
  p_actor_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wo public.kpp_work_orders%ROWTYPE;
  v_alloc_item jsonb;
  v_alloc public.kpp_worker_material_allocations%ROWTYPE;
  v_batch public.kpp_raw_material_batches%ROWTYPE;
  v_used numeric(14,3);
  v_ret numeric(14,3);
  v_ret_grams numeric(14,2);
  v_ret_cost numeric(14,2);
  v_used_grams numeric(14,2) := 0;
  v_ret_grams_total numeric(14,2) := 0;
  v_receipt_no text;
  v_receipt_id uuid;
  v_wage numeric(14,2);
BEGIN
  SELECT * INTO v_wo FROM public.kpp_work_orders WHERE id = p_work_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assigned saree work order not found.'; END IF;
  IF coalesce(p_received_units, 0) < 0 THEN
    RAISE EXCEPTION 'Received saree count cannot be negative.';
  END IF;

  IF p_allocations IS NOT NULL AND jsonb_typeof(p_allocations) = 'array' THEN
    FOR v_alloc_item IN SELECT value FROM jsonb_array_elements(p_allocations) LOOP
      SELECT * INTO v_alloc
      FROM public.kpp_worker_material_allocations
      WHERE id = (v_alloc_item->>'allocation_id')::uuid AND work_order_id = v_wo.id
      FOR UPDATE;
      IF NOT FOUND THEN CONTINUE; END IF;

      v_used := GREATEST(0, coalesce((v_alloc_item->>'used_qty')::numeric, 0));
      v_ret := GREATEST(0, coalesce((v_alloc_item->>'returned_qty')::numeric, 0));

      IF v_used + v_ret > v_alloc.qty_outstanding + 0.001 THEN
        RAISE EXCEPTION 'Used + Returned (% + %) exceeds remaining out quantity (%) for %.',
          v_used, v_ret, v_alloc.qty_outstanding, v_alloc.material_name;
      END IF;

      -- If mark_completed is checked and user didn't account for tiny remainder, auto-consume remainder so worker out clears cleanly
      IF coalesce(p_mark_completed, false) AND (v_used + v_ret) < v_alloc.qty_outstanding THEN
        v_used := GREATEST(0, v_alloc.qty_outstanding - v_ret);
      END IF;

      UPDATE public.kpp_worker_material_allocations
      SET qty_consumed = qty_consumed + v_used,
          qty_returned = qty_returned + v_ret,
          updated_at = now()
      WHERE id = v_alloc.id;

      v_used_grams := v_used_grams + CASE WHEN v_alloc.unit_type = 'units' THEN v_used ELSE round(v_used * 1000.0, 2) END;

      IF v_ret > 0 THEN
        v_ret_grams := CASE WHEN v_alloc.unit_type = 'units' THEN v_ret ELSE round(v_ret * 1000.0, 2) END;
        v_ret_cost := round(v_ret * v_alloc.rate_per_unit_inr, 2);
        v_ret_grams_total := v_ret_grams_total + v_ret_grams;

        SELECT * INTO v_batch FROM public.kpp_raw_material_batches WHERE id = v_alloc.batch_id FOR UPDATE;
        IF FOUND THEN
          UPDATE public.kpp_raw_material_batches
          SET available_qty = LEAST(received_qty, available_qty + v_ret),
              available_qty_grams = LEAST(received_qty_grams, available_qty_grams + v_ret_grams)
          WHERE id = v_batch.id;

          INSERT INTO public.kpp_raw_material_movements (
            batch_id, material_type_id, movement_type, quantity_delta_grams,
            unit_cost_per_gram_inr, value_delta_inr, reference_type, reference_id, notes, created_by
          ) VALUES (
            v_batch.id, v_batch.material_type_id, 'work_order_return', v_ret_grams,
            CASE WHEN v_ret_grams > 0 THEN round(v_ret_cost / v_ret_grams, 4) ELSE 0 END,
            v_ret_cost, 'work_order', v_wo.id,
            'Unused returned from ' || v_wo.work_order_number || ' (' || v_alloc.material_name || ')',
            p_actor_user_id
          );
        END IF;
      END IF;
    END LOOP;
  END IF;

  -- If marking completed and some allocations weren't passed in payload, clear them as consumed too
  IF coalesce(p_mark_completed, false) THEN
    UPDATE public.kpp_worker_material_allocations
    SET qty_consumed = qty_issued - qty_returned,
        updated_at = now()
    WHERE work_order_id = v_wo.id AND qty_outstanding > 0;
  END IF;

  v_wage := GREATEST(0, coalesce(p_wage_inr, coalesce(p_received_units, 0) * coalesce(v_wo.agreed_rate_per_unit_inr, 0)));
  v_receipt_no := 'PR-' || lpad(nextval('public.kpp_prod_receipt_seq')::text, 6, '0');

  INSERT INTO public.kpp_production_receipts (
    receipt_number, work_order_id, worker_id, product_id,
    finished_units, accepted_units, finished_weight_grams, wastage_grams, usable_leftover_grams,
    quality_status, agreed_labor_rate_inr, total_labor_earned_inr,
    material_cost_allocated_inr, unit_production_cost_inr, received_date, notes, received_by
  ) VALUES (
    v_receipt_no, v_wo.id, v_wo.worker_id, v_wo.product_id,
    coalesce(p_received_units, 0), coalesce(p_received_units, 0), v_used_grams, 0, v_ret_grams_total,
    'accepted', coalesce(v_wo.agreed_rate_per_unit_inr, 0), v_wage,
    v_wo.total_issued_cost_inr,
    CASE WHEN coalesce(p_received_units, 0) > 0 THEN round((v_wo.total_issued_cost_inr + v_wage) / p_received_units, 2) ELSE 0 END,
    CURRENT_DATE, p_notes, p_actor_user_id
  ) RETURNING id INTO v_receipt_id;

  IF v_wo.product_id IS NOT NULL AND coalesce(p_received_units, 0) > 0 THEN
    UPDATE public.kpp_products
    SET stock_count = stock_count + p_received_units,
        is_out_of_stock = false,
        updated_at = now()
    WHERE id = v_wo.product_id;

    INSERT INTO public.kpp_stock_movements (
      product_id, movement_type, quantity_delta, reference_type, reference_id, notes, created_by
    ) VALUES (
      v_wo.product_id, 'production_receipt', p_received_units, 'production_receipt', v_receipt_id,
      'Saree received inside (' || v_receipt_no || ')', p_actor_user_id
    );
  END IF;

  IF v_wage > 0 THEN
    INSERT INTO public.kpp_worker_ledger (
      worker_id, entry_type, direction, amount_inr, work_order_id, production_receipt_id, entry_date, notes, created_by
    ) VALUES (
      v_wo.worker_id, 'wage_accrual', 'credit', v_wage, v_wo.id, v_receipt_id,
      CURRENT_DATE, 'Wage accrued for ' || coalesce(p_received_units, 0) || ' saree(s) (' || v_wo.design_name || ')', p_actor_user_id
    );
  END IF;

  UPDATE public.kpp_work_orders
  SET total_received_units = total_received_units + coalesce(p_received_units, 0),
      total_finished_grams = total_finished_grams + v_used_grams,
      total_returned_leftover_grams = total_returned_leftover_grams + v_ret_grams_total,
      status = CASE
        WHEN coalesce(p_mark_completed, false) OR NOT EXISTS (
          SELECT 1 FROM public.kpp_worker_material_allocations WHERE work_order_id = v_wo.id AND qty_outstanding > 0
        ) THEN 'completed'
        ELSE 'partially_received'
      END,
      updated_at = now()
  WHERE id = v_wo.id;

  RETURN jsonb_build_object('receipt_number', v_receipt_no, 'work_order_number', v_wo.work_order_number, 'sarees_received', coalesce(p_received_units, 0));
END;
$$;
