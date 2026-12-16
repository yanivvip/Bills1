-- The supply contract of a meter (a PDF or a picture), kept for the landlord next to the meter.
-- Private bucket, files at  <org id>/<meter id>/<file> ; only the landlord's organization (and an administrator) can see them.
alter table public.meters
  add column contract_path text check (contract_path is null or char_length(contract_path) <= 300),
  add column contract_name text check (contract_name is null or char_length(contract_name) <= 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meter-docs', 'meter-docs', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy meter_docs_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'meter-docs'
    and exists (
      select 1 from public.meters m
      where m.id::text = (storage.foldername(objects.name))[2]
        and m.org_id::text = (storage.foldername(objects.name))[1]
        and (public.is_org_member(m.org_id) or public.is_platform_admin())
    )
  );

create policy meter_docs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'meter-docs'
    and exists (
      select 1 from public.meters m
      where m.id::text = (storage.foldername(objects.name))[2]
        and m.org_id::text = (storage.foldername(objects.name))[1]
        and public.can_manage_org(m.org_id)
    )
  );

create policy meter_docs_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'meter-docs'
    and exists (
      select 1 from public.meters m
      where m.id::text = (storage.foldername(objects.name))[2]
        and m.org_id::text = (storage.foldername(objects.name))[1]
        and public.can_manage_org(m.org_id)
    )
  );
