create table public.service_areas (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  town text not null check (btrim(town) <> ''),
  area text not null check (btrim(area) <> ''),
  town_key text generated always as (lower(btrim(town))) stored,
  area_key text generated always as (lower(btrim(area))) stored,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint service_areas_town_area_unique unique (town_key, area_key)
);

create function public.service_areas_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.service_areas_set_updated_at() from public, anon, authenticated;

create trigger service_areas_set_updated_at_trg
  before update on public.service_areas
  for each row execute function public.service_areas_set_updated_at();

alter table public.service_areas enable row level security;

create policy "service_areas_admin_service_read" on public.service_areas
  for select to authenticated
  using (public.staff_role(auth.uid()) in ('admin', 'service'));

create policy "service_areas_admin_write" on public.service_areas
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.service_areas from public, anon, authenticated;
grant select, insert, update, delete on public.service_areas to authenticated;