-- Attach KPP Administrators to public.kpp_admin_members
-- Run this in the Supabase Dashboard -> SQL Editor
insert into public.kpp_admin_members (user_id, email, role)
select id, email, 'owner'
from auth.users
where lower(email) in (lower('kalaivanan28901@gmail.com'), lower('moganjana711@gmail.com'))
on conflict (user_id) do update set email = excluded.email, role = 'owner';
