-- Customer identity, delivery details, safe order placement and customer invoices.
create table if not exists public.kpp_customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', phone text, phone_verified_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.kpp_customer_profiles enable row level security;
grant select, insert, update on public.kpp_customer_profiles to authenticated;
drop policy if exists "Customers manage their own profile" on public.kpp_customer_profiles;
create policy "Customers manage their own profile" on public.kpp_customer_profiles
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.kpp_customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Home', full_name text not null, phone text not null,
  address_line1 text not null, address_line2 text not null default '', city text not null,
  state text not null, postal_code text not null, country text not null default 'India',
  is_default boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists kpp_customer_addresses_user_idx on public.kpp_customer_addresses(user_id, is_default desc);
alter table public.kpp_customer_addresses enable row level security;
grant select, insert, update, delete on public.kpp_customer_addresses to authenticated;
drop policy if exists "Customers manage their own addresses" on public.kpp_customer_addresses;
create policy "Customers manage their own addresses" on public.kpp_customer_addresses
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.kpp_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('KPP-' || to_char(now(),'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text,1,6))),
  user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'placed' check (status in ('placed','confirmed','packed','shipped','delivered','cancelled')),
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  payment_method text not null default 'cod' check (payment_method in ('cod','razorpay')),
  shipping_address jsonb not null check (jsonb_typeof(shipping_address)='object'),
  subtotal_inr numeric(12,2) not null default 0 check (subtotal_inr>=0),
  shipping_inr numeric(12,2) not null default 0 check (shipping_inr>=0),
  total_inr numeric(12,2) not null default 0 check (total_inr>=0),
  placed_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists kpp_orders_customer_date_idx on public.kpp_orders(user_id, placed_at desc);
create index if not exists kpp_orders_admin_date_idx on public.kpp_orders(placed_at desc);
alter table public.kpp_orders enable row level security;
grant select on public.kpp_orders to authenticated;
grant update (status,payment_status,updated_at) on public.kpp_orders to authenticated;
drop policy if exists "Customers view their own orders" on public.kpp_orders;
create policy "Customers view their own orders" on public.kpp_orders for select to authenticated
  using ((select auth.uid())=user_id or exists(select 1 from public.kpp_admin_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin','staff')));
drop policy if exists "KPP admins update order status" on public.kpp_orders;
create policy "KPP admins update order status" on public.kpp_orders for update to authenticated
  using (exists(select 1 from public.kpp_admin_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin','staff')))
  with check (exists(select 1 from public.kpp_admin_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin','staff')));

create table if not exists public.kpp_order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.kpp_orders(id) on delete cascade,
  product_id uuid references public.kpp_products(id) on delete set null, product_name text not null, sku text not null,
  quantity integer not null check (quantity between 1 and 20), unit_price_inr numeric(12,2) not null check (unit_price_inr>=0),
  line_total_inr numeric(12,2) generated always as (quantity*unit_price_inr) stored
);
create index if not exists kpp_order_items_order_idx on public.kpp_order_items(order_id);
alter table public.kpp_order_items enable row level security;
grant select on public.kpp_order_items to authenticated;
drop policy if exists "Customers view their own order items" on public.kpp_order_items;
create policy "Customers view their own order items" on public.kpp_order_items for select to authenticated
  using (exists(select 1 from public.kpp_orders o where o.id=order_id and (o.user_id=(select auth.uid()) or exists(select 1 from public.kpp_admin_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin','staff')))));

-- The RPC reads published product prices and decrements stock atomically. The browser never supplies totals.
create or replace function public.place_kpp_order(p_items jsonb, p_address jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_user uuid := auth.uid(); v_order public.kpp_orders; v_item jsonb; v_product public.kpp_products;
  v_quantity integer; v_subtotal numeric(12,2) := 0;
begin
  if v_user is null then raise exception 'Sign in before placing an order'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 20 then raise exception 'Your bag must contain between 1 and 20 items'; end if;
  if jsonb_typeof(p_address) <> 'object' or coalesce(trim(p_address->>'full_name'),'')='' or coalesce(trim(p_address->>'phone'),'')='' or coalesce(trim(p_address->>'address_line1'),'')='' or coalesce(trim(p_address->>'city'),'')='' or coalesce(trim(p_address->>'state'),'')='' or coalesce(trim(p_address->>'postal_code'),'')='' then raise exception 'Complete all required delivery address fields'; end if;
  insert into public.kpp_orders(user_id,shipping_address) values(v_user,p_address) returning * into v_order;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity < 1 or v_quantity > 20 then raise exception 'Invalid item quantity'; end if;
    select * into v_product from public.kpp_products where id=(v_item->>'product_id')::uuid and is_published and not is_demo for update;
    if not found then raise exception 'A saree in your bag is no longer available'; end if;
    if v_product.price_inr is null then raise exception 'A saree in your bag needs a confirmed price before checkout'; end if;
    if v_product.stock_count < v_quantity then raise exception 'Insufficient stock for %',v_product.name; end if;
    update public.kpp_products set stock_count=stock_count-v_quantity,updated_at=now() where id=v_product.id;
    insert into public.kpp_order_items(order_id,product_id,product_name,sku,quantity,unit_price_inr) values(v_order.id,v_product.id,v_product.name,v_product.sku,v_quantity,v_product.price_inr);
    v_subtotal := v_subtotal + v_product.price_inr*v_quantity;
  end loop;
  update public.kpp_orders set subtotal_inr=v_subtotal,total_inr=v_subtotal,updated_at=now() where id=v_order.id returning * into v_order;
  return to_jsonb(v_order);
end;
$function$;
revoke all on function public.place_kpp_order(jsonb,jsonb) from public, anon;
grant execute on function public.place_kpp_order(jsonb,jsonb) to authenticated;

alter table public.kpp_invoices add column if not exists customer_user_id uuid references auth.users(id) on delete set null;
alter table public.kpp_invoices add column if not exists order_id uuid references public.kpp_orders(id) on delete set null;
create index if not exists kpp_invoices_customer_idx on public.kpp_invoices(customer_user_id,invoice_date desc);
drop policy if exists "Customers can view their own invoices" on public.kpp_invoices;
create policy "Customers can view their own invoices" on public.kpp_invoices for select to authenticated using (customer_user_id=(select auth.uid()));
drop policy if exists "Customers can download their own invoice PDFs" on storage.objects;
create policy "Customers can download their own invoice PDFs" on storage.objects for select to authenticated using (
  bucket_id='kpp-invoice-files' and exists(select 1 from public.kpp_invoices i where i.pdf_storage_path=name and i.customer_user_id=(select auth.uid()))
);
