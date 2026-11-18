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
