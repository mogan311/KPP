-- KPP Silks: Admin CMS (Site Console), Extended Catalog Pricing/Collections/Showcase & DB Reset
-- Run once in the Supabase SQL Editor for project mmguvunrboukrwhmaeqd.

-- 1. Clear all existing seed / test products so Admin starts with a fresh catalog
delete from public.kpp_products;

-- 2. Extend public.kpp_products with Saree Type, Multi-Collections, MRP/Discount, and 8-Slot Showcase ordering
alter table public.kpp_products
  add column if not exists saree_type text not null default 'Silk Saree',
  add column if not exists collections text[] not null default '{}',
  add column if not exists mrp_inr numeric(12,2) check (mrp_inr is null or mrp_inr >= 0),
  add column if not exists discount_percent numeric(5,2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
  add column if not exists show_in_top8 boolean not null default false,
  add column if not exists top8_order integer not null default 0,
  add column if not exists show_in_handloom8 boolean not null default false,
  add column if not exists handloom8_order integer not null default 0;

create index if not exists kpp_products_top8_idx on public.kpp_products (show_in_top8, top8_order);
create index if not exists kpp_products_handloom8_idx on public.kpp_products (show_in_handloom8, handloom8_order);

-- 3. Public-read / Admin-write Site Console & Custom Colors configuration table
create table if not exists public.kpp_site_config (
  id text primary key default 'main',
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  custom_colors jsonb not null default '[]'::jsonb check (jsonb_typeof(custom_colors) = 'array'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.kpp_site_config enable row level security;

grant select on public.kpp_site_config to anon, authenticated;
grant insert, update on public.kpp_site_config to authenticated;

drop policy if exists "Visitors can read KPP site configuration" on public.kpp_site_config;
create policy "Visitors can read KPP site configuration" on public.kpp_site_config
  for select to anon, authenticated using (true);

drop policy if exists "KPP admins can insert site configuration" on public.kpp_site_config;
create policy "KPP admins can insert site configuration" on public.kpp_site_config
  for insert to authenticated with check (exists (
    select 1 from public.kpp_admin_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));

drop policy if exists "KPP admins can update site configuration" on public.kpp_site_config;
create policy "KPP admins can update site configuration" on public.kpp_site_config
  for update to authenticated using (exists (
    select 1 from public.kpp_admin_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  )) with check (exists (
    select 1 from public.kpp_admin_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));

insert into public.kpp_site_config (id, config, custom_colors)
values ('main', '{}'::jsonb, '[]'::jsonb)
on conflict (id) do nothing;

-- 4. Ensure product media bucket supports site-console banners, product photos, and optional MP4 clips
update storage.buckets
set
  public = true,
  file_size_limit = 20971520,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4']
where id = 'kpp-product-media';

-- 5. Enable Realtime replication if available so Admin edits push live to Storefront
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.kpp_products;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.kpp_site_config;
    exception when duplicate_object then null;
    end;
  end if;
end
$$;
