export type AdminRole =
  | 'owner'
  | 'administrator'
  | 'admin'
  | 'inventory_manager'
  | 'production_manager'
  | 'billing_staff'
  | 'accountant'
  | 'read_only'
  | 'staff';

export type PermissionKey =
  | '*'
  | 'dashboard:read'
  | 'catalog:read'
  | 'catalog:write'
  | 'catalog:publish'
  | 'orders:read'
  | 'orders:write'
  | 'orders:refund'
  | 'inventory:read'
  | 'inventory:write'
  | 'production:read'
  | 'production:write'
  | 'production:approve_discrepancy'
  | 'billing:read'
  | 'billing:pos'
  | 'billing:void'
  | 'gst:read'
  | 'gst:write'
  | 'accounting:read'
  | 'accounting:close'
  | 'site:read'
  | 'site:write'
  | 'settings:read'
  | 'settings:write'
  | 'audit:read';

export interface AdminMember {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  role: AdminRole;
  is_active: boolean;
  permissions_override: string[];
  created_at: string;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  saree_type: 'Silk Saree' | 'Normal Saree';
  collection_name: string | null;
  collections: string[];
  category: string;
  mrp_inr: number;
  discount_percent: number;
  price_inr: number;
  cost_price_inr: number;
  colour: string | null;
  colour_hex: string | null;
  material: string | null;
  weave: string | null;
  saree_length: string | null;
  blouse_details: string | null;
  unit_weight_grams: number | null;
  hsn_code: string;
  tax_classification: string;
  description: string | null;
  care_instructions: string | null;
  stock_count: number;
  reserved_count: number;
  reorder_level: number;
  is_out_of_stock: boolean;
  blouse_image_url: string | null;
  image_url: string | null;
  image_urls: string[];
  is_published: boolean;
  is_archived: boolean;
  show_in_top8: boolean;
  top8_order: number;
  show_in_handloom8: boolean;
  handloom8_order: number;
  created_at: string;
  updated_at: string;
}

export interface ColorSwatch {
  name: string;
  hex: string;
}

export interface OfferItemConfig {
  id: string;
  name: string;
  sku: string;
  mrp: number;
  baseDiscount: number;
  offerDiscount: number;
  image_url: string;
}

export interface SiteConfigData {
  hero: {
    videoSrc: string;
    poster: string;
  };
  festival: {
    badge: string;
    title: string;
    description: string;
    image: string;
    buttonText: string;
    buttonLink: string;
  };
  handloomSection: {
    kicker: string;
    title: string;
  };
  categories: Array<{
    name: string;
    subtitle: string;
    image: string;
    link: string;
  }>;
  offers: {
    enabled: boolean;
    name: string;
    subtitle: string;
    image: string;
    link: string;
    defaultDiscount: number;
    items: OfferItemConfig[];
  };
  craft: {
    title: string;
    description: string;
    videoSrc: string;
    poster: string;
  };
}

export interface BusinessSettings {
  id: string;
  legal_name: string;
  trade_name: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  state_code: string;
  pincode: string;
  gstin: string;
  pan: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  invoice_series_online: string;
  invoice_series_pos: string;
  fiscal_year_start_month: number;
  wastage_tolerance_pct: number;
  is_verified_for_production: boolean;
  verification_notes: string | null;
  verified_at: string | null;
}

export interface GstRule {
  id: string;
  rule_name: string;
  tax_classification: string;
  hsn_code: string;
  min_unit_price_inr: number;
  max_unit_price_inr: number | null;
  gst_rate_pct: number;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  customer_id: string | null;
  channel: 'online' | 'pos';
  status: string;
  payment_status: string;
  payment_method: string | null;
  subtotal_inr: number;
  discount_inr: number;
  tax_inr: number;
  shipping_inr: number;
  total_inr: number;
  shipping_address: Record<string, string> | null;
  place_of_supply_state: string | null;
  place_of_supply_code: string | null;
  placed_at: string;
}

export interface InvoiceRecord {
  id: string;
  bill_no: string;
  invoice_date: string;
  fiscal_year: string;
  series_code: string;
  channel: 'online' | 'pos';
  order_id: string | null;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  customer_gstin: string | null;
  billing_address: string | null;
  place_of_supply_state: string | null;
  place_of_supply_code: string | null;
  tax_mode: 'intra' | 'inter' | 'exempt';
  subtotal_inr: number;
  discount_inr: number;
  taxable_value_inr: number;
  cgst_inr: number;
  sgst_inr: number;
  igst_inr: number;
  total_inr: number;
  payment_method: string | null;
  payment_status: string;
  status: 'issued' | 'voided' | 'credited' | 'partially_credited';
  seller_snapshot: Partial<BusinessSettings>;
  tax_snapshot: Record<string, unknown>;
  retention_until: string;
  source_invoice_url: string | null;
  created_at: string;
  lines?: InvoiceLineRecord[];
}

export interface InvoiceLineRecord {
  id: string;
  invoice_id: string;
  product_id: string | null;
  sku: string;
  description: string;
  hsn_code: string;
  tax_classification: string;
  quantity: number;
  unit_rate_inr: number;
  discount_inr: number;
  taxable_value_inr: number;
  gst_rate_pct: number;
  cgst_rate_pct: number;
  cgst_amount_inr: number;
  sgst_rate_pct: number;
  sgst_amount_inr: number;
  igst_rate_pct: number;
  igst_amount_inr: number;
  line_total_inr: number;
}
