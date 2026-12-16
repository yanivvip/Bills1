-- A renter may read only the "how to pay" text of the organization they rent from.
create or replace function public.my_payment_details()
returns text language sql stable security definer set search_path = '' as $$
  select s.payment_details
  from public.org_settings s
  where public.is_org_renter(s.org_id) and s.payment_details <> ''
  limit 1;
$$;
revoke execute on function public.my_payment_details() from public, anon;
grant  execute on function public.my_payment_details() to authenticated;
