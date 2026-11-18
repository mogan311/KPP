-- KPP Silks storefront and private admin/invoice archive.
-- Run against the dedicated kpp-silks-store project only.
create table public.kpp_admin_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'admin' check (role in ('owner','admin','staff')),
  created_at timestamptz not null default now()
);
alter table public.kpp_admin_members enable row level security;
grant select on public.kpp_admin_members to authenticated;
create policy "Admins can read their own membership" on public.kpp_admin_members
  for select to authenticated using ((select auth.uid()) = user_id);

create table public.kpp_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sku text not null unique,
  name text not null,
  collection_name text not null,
  category text not null,
  description text not null default '',
  price_inr numeric(12,2) check (price_inr is null or price_inr >= 0),
  colour text,
  colour_hex text,
  material text,
  weave text,
  saree_length text,
  blouse_details text,
  care_instructions text,
  stock_count integer not null default 0 check (stock_count >= 0),
  image_url text,
  image_urls text[] not null default '{}',
  is_published boolean not null default false,
  is_demo boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index kpp_products_catalog_idx on public.kpp_products (is_published, collection_name, created_at desc);
create index kpp_products_colour_idx on public.kpp_products (colour);
alter table public.kpp_products enable row level security;
grant select on public.kpp_products to anon, authenticated;
grant insert, update, delete on public.kpp_products to authenticated;
create policy "Visitors can view published KPP products" on public.kpp_products
  for select to anon, authenticated using (is_published or exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin','staff')
  ));
create policy "KPP admins can add products" on public.kpp_products
  for insert to authenticated with check (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));
create policy "KPP admins can edit products" on public.kpp_products
  for update to authenticated using (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  )) with check (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));
create policy "KPP admins can remove products" on public.kpp_products
  for delete to authenticated using (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));

create table public.kpp_invoices (
  id uuid primary key default gen_random_uuid(),
  bill_no text not null unique,
  invoice_date date not null,
  customer_name text not null,
  customer_email text,
  customer_phone text,
  customer_gstin text,
  billing_address text,
  currency text not null default 'INR' check (currency = 'INR'),
  subtotal_inr numeric(12,2) not null check (subtotal_inr >= 0),
  discount_inr numeric(12,2) not null default 0 check (discount_inr >= 0),
  cgst_inr numeric(12,2) not null default 0 check (cgst_inr >= 0),
  sgst_inr numeric(12,2) not null default 0 check (sgst_inr >= 0),
  igst_inr numeric(12,2) not null default 0 check (igst_inr >= 0),
  total_inr numeric(12,2) not null check (total_inr >= 0),
  line_items jsonb not null default '[]'::jsonb check (jsonb_typeof(line_items) = 'array'),
  invoice_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(invoice_payload) = 'object'),
  source_invoice_id text,
  source_invoice_url text,
  pdf_storage_path text,
  retention_until date not null,
  archived_at timestamptz not null default now(),
  archived_by uuid references auth.users(id) on delete set null,
  check (retention_until >= invoice_date + interval '7 years')
);
create index kpp_invoices_date_bill_idx on public.kpp_invoices (invoice_date desc, bill_no desc);
create index kpp_invoices_customer_idx on public.kpp_invoices (customer_name);
alter table public.kpp_invoices enable row level security;
grant select, insert, update on public.kpp_invoices to authenticated;
create policy "KPP admins can view invoices" on public.kpp_invoices
  for select to authenticated using (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin','staff')
  ));
create policy "KPP admins can archive invoices" on public.kpp_invoices
  for insert to authenticated with check (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin','staff')
  ));
create policy "KPP admins can correct invoices" on public.kpp_invoices
  for update to authenticated using (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  )) with check (exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));
-- Deliberately no authenticated DELETE policy on the invoice archive.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kpp-product-media','kpp-product-media',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kpp-invoice-files','kpp-invoice-files',false,20971520,array['application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy "Public can view published product media" on storage.objects
  for select to anon, authenticated using (bucket_id = 'kpp-product-media');
create policy "KPP admins upload product media" on storage.objects
  for insert to authenticated with check (bucket_id = 'kpp-product-media' and exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));
create policy "KPP admins replace product media" on storage.objects
  for update to authenticated using (bucket_id = 'kpp-product-media' and exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  )) with check (bucket_id = 'kpp-product-media' and exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));
create policy "KPP admins remove product media" on storage.objects
  for delete to authenticated using (bucket_id = 'kpp-product-media' and exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));
create policy "KPP admins read invoice files" on storage.objects
  for select to authenticated using (bucket_id = 'kpp-invoice-files' and exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin','staff')
  ));
create policy "KPP admins store invoice files" on storage.objects
  for insert to authenticated with check (bucket_id = 'kpp-invoice-files' and exists (
    select 1 from public.kpp_admin_members m where m.user_id = (select auth.uid()) and m.role in ('owner','admin','staff')
  ));

create table if not exists public.kpp_customer_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cart jsonb not null default '[]'::jsonb check (jsonb_typeof(cart) = 'array'),
  wishlist jsonb not null default '[]'::jsonb check (jsonb_typeof(wishlist) = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.kpp_customer_state enable row level security;
grant select, insert, update on public.kpp_customer_state to authenticated;
drop policy if exists "Customers can view their own shopping state" on public.kpp_customer_state;
create policy "Customers can view their own shopping state" on public.kpp_customer_state for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Customers can create their own shopping state" on public.kpp_customer_state;
create policy "Customers can create their own shopping state" on public.kpp_customer_state for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Customers can update their own shopping state" on public.kpp_customer_state;
create policy "Customers can update their own shopping state" on public.kpp_customer_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
