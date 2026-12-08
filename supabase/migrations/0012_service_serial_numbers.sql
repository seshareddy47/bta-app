lock table public.services_base in access exclusive mode;

create table public.service_serial_counters (
  serial_year integer primary key check (serial_year between 1 and 9999),
  last_number bigint not null check (last_number > 0)
);

revoke all on public.service_serial_counters from public, anon, authenticated;

with existing_serials as (
  select
    case when "serialNo" ~ '^SN[0-9]{4}[0-9]{3,}$'
      then substring("serialNo" from 3 for 4)::integer end as serial_year,
    case when "serialNo" ~ '^SN[0-9]{4}[0-9]{3,}$'
      then substring("serialNo" from 7)::bigint end as serial_number
  from public.services_base
)
insert into public.service_serial_counters (serial_year, last_number)
select serial_year, max(serial_number)
from existing_serials
where serial_year between 1 and 9999 and serial_number > 0
group by serial_year;

create function public.next_service_serial_no(p_year integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number bigint;
begin
  insert into public.service_serial_counters as counters (serial_year, last_number)
  values (p_year, 1)
  on conflict (serial_year) do update
    set last_number = counters.last_number + 1
  returning last_number into v_number;

  return 'SN' || pg_catalog.lpad(p_year::text, 4, '0')
    || pg_catalog.repeat('0', greatest(0, 3 - pg_catalog.length(v_number::text)))
    || v_number::text;
end;
$$;

revoke all on function public.next_service_serial_no(integer) from public, anon, authenticated;

alter table public.services_base
  alter column "serialNo" set default public.next_service_serial_no(
    extract(year from pg_catalog.clock_timestamp() at time zone 'Asia/Kolkata')::integer
  );
