create index if not exists kpp_products_created_by_idx on public.kpp_products (created_by) where created_by is not null;
create index if not exists kpp_invoices_archived_by_idx on public.kpp_invoices (archived_by) where archived_by is not null;
