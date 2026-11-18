-- Cover added customer/order foreign keys and combine invoice read access in one RLS policy.
create index if not exists kpp_invoices_customer_user_id_idx on public.kpp_invoices(customer_user_id);
create index if not exists kpp_invoices_order_id_idx on public.kpp_invoices(order_id);
create index if not exists kpp_order_items_product_id_idx on public.kpp_order_items(product_id);
drop policy if exists "Customers can view their own invoices" on public.kpp_invoices;
drop policy if exists "KPP admins can view invoices" on public.kpp_invoices;
create policy "Customers and admins can view invoices" on public.kpp_invoices for select to authenticated using (
  customer_user_id=(select auth.uid()) or exists(
    select 1 from public.kpp_admin_members m
    where m.user_id=(select auth.uid()) and m.role in ('owner','admin','staff')
  )
);
