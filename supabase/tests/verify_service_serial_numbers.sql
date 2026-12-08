begin;

do $$
declare
  first_serial text;
  second_serial text;
  following_year_serial text;
  after_999_serial text;
begin
  delete from public.service_serial_counters where serial_year in (1, 2);

  first_serial := public.next_service_serial_no(1);
  second_serial := public.next_service_serial_no(1);
  following_year_serial := public.next_service_serial_no(2);

  if first_serial <> 'SN0001001' or second_serial <> 'SN0001002'
    or following_year_serial <> 'SN0002001' then
    raise exception 'Yearly service serial numbering failed';
  end if;

  update public.service_serial_counters set last_number = 999 where serial_year = 1;
  after_999_serial := public.next_service_serial_no(1);
  if after_999_serial <> 'SN00011000' then
    raise exception 'Service serial numbers must not be truncated after 999';
  end if;

  if pg_catalog.has_table_privilege('authenticated', 'public.service_serial_counters', 'INSERT')
    or pg_catalog.has_function_privilege('authenticated', 'public.next_service_serial_no(integer)', 'EXECUTE') then
    raise exception 'Service serial counters must not be directly accessible to authenticated users';
  end if;
end;
$$;

do $$
declare admin_id uuid;
begin
  select id into strict admin_id from public.staff_profiles_base
    where role = 'admin' and active and nullif(btrim(name), '') is not null limit 1;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
end;
$$;

set local role authenticated;
do $$
declare
  first_serial text;
  second_serial text;
  current_year text := pg_catalog.to_char(pg_catalog.clock_timestamp() at time zone 'Asia/Kolkata', 'YYYY');
begin
  insert into public.services ("complaintDate", "customerName", mobile, "townVillage", "complaintType")
  values (current_date, 'Test', '9999999999', 'Test', 'repair')
  returning "serialNo" into first_serial;
  insert into public.services ("complaintDate", "customerName", mobile, "townVillage", "complaintType")
  values (current_date, 'Test', '9999999999', 'Test', 'repair')
  returning "serialNo" into second_serial;

  if first_serial !~ ('^SN' || current_year || '[0-9]{3,}$')
    or substring(second_serial from 7)::bigint <> substring(first_serial from 7)::bigint + 1
    or substring(second_serial from 1 for 6) <> 'SN' || current_year then
    raise exception 'Service insert did not generate consecutive current-year serial numbers';
  end if;
end;
$$;

rollback;
