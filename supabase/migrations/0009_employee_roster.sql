alter table public.employees_base
  add column if not exists location text not null default '';

alter table public.employees_base
  drop constraint if exists employees_base_role_check,
  drop constraint if exists employees_base_role_supported_check;

alter table public.employees_base
  add constraint employees_base_role_supported_check
  check (role in (
    'manager', 'sales', 'technician', 'admin', 'proprietor', 'business-manager',
    'head-of-marketing', 'stock-manager', 'receptionist', 'helper', 'service'
  ));

create or replace view public.employees as
  select
    id, "empId", name, role, phone, email, "joinDate", status,
    case when public.is_admin() then salary else null end as salary,
    location
  from public.employees_base
  where public.staff_role(auth.uid()) is not null;

create or replace function public.employees_view_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employees_base;
begin
  if not public.is_admin() then
    raise exception 'only admins can add employees';
  end if;
  insert into public.employees_base
    (id, "empId", name, role, phone, email, "joinDate", salary, status, location)
  values (
    coalesce(new.id, pg_catalog.gen_random_uuid()), new."empId", new.name, new.role, new.phone, new.email,
    new."joinDate", coalesce(new.salary, 0), coalesce(new.status, 'active'), coalesce(new.location, '')
  )
  returning * into v_row;

  new.id := v_row.id;
  new.salary := v_row.salary;
  new.status := v_row.status;
  new.location := v_row.location;
  return new;
end;
$$;

create or replace function public.employees_view_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'only admins can update employees';
  end if;
  update public.employees_base set
    "empId" = new."empId",
    name = new.name,
    role = new.role,
    phone = new.phone,
    email = new.email,
    "joinDate" = new."joinDate",
    salary = new.salary,
    status = new.status,
    location = coalesce(new.location, '')
  where id = old.id;
  return new;
end;
$$;

create temporary table employee_roster_seed (
  name text not null,
  role text not null,
  phone text not null,
  email text not null,
  join_date date not null,
  salary numeric not null,
  status text not null,
  location text not null
);

insert into employee_roster_seed (name, role, phone, email, join_date, salary, status, location)
values
  ('Lakshmi Kamala', 'proprietor', '+91 9666519999', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Sesha Reddy', 'business-manager', '+91 9121424888', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Annapurna', 'head-of-marketing', '+91 9666519999', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Hema Latha', 'manager', '+91 7799810777', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Prasad', 'stock-manager', '+91 7799210777', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Ravi', 'receptionist', '+91 9032281559', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Chalapathi', 'technician', '+91 8886771333', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Ajith', 'technician', '+91 9154242341', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Krishna', 'technician', '+91 9951317284', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Anand', 'helper', '+91 7075123859', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Suresh', 'helper', '+91 7032351048', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Appanna', 'service', '+91 9346155242', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
  ('Veera Babu', 'manager', '+91 9912698182', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'KSR Electronics'),
  ('Raghava', 'stock-manager', '+91 9603070465', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'KSR Electronics'),
  ('Kumar', 'sales', '+91 8919383943', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'KSR Electronics');

update public.employees_base employee
set role = seed.role,
    phone = seed.phone,
    email = seed.email,
    "joinDate" = seed.join_date,
    salary = seed.salary,
    status = seed.status,
    location = seed.location
from employee_roster_seed seed
where pg_catalog.lower(pg_catalog.btrim(employee.name)) = pg_catalog.lower(pg_catalog.btrim(seed.name))
  and pg_catalog.right(pg_catalog.regexp_replace(employee.phone, '[^0-9]', '', 'g'), 10)
    = pg_catalog.right(pg_catalog.regexp_replace(seed.phone, '[^0-9]', '', 'g'), 10);

with new_employees as (
  select seed.*
  from employee_roster_seed seed
  where not exists (
    select 1
    from public.employees_base employee
    where pg_catalog.lower(pg_catalog.btrim(employee.name)) = pg_catalog.lower(pg_catalog.btrim(seed.name))
      and pg_catalog.right(pg_catalog.regexp_replace(employee.phone, '[^0-9]', '', 'g'), 10)
        = pg_catalog.right(pg_catalog.regexp_replace(seed.phone, '[^0-9]', '', 'g'), 10)
  )
), numbered_employees as (
  select new_employees.*,
    coalesce((
      select pg_catalog.max((pg_catalog.regexp_match(employee."empId", '^EMP([0-9]+)$'))[1]::bigint)
      from public.employees_base employee
      where employee."empId" ~ '^EMP[0-9]+$'
    ), 0) + pg_catalog.row_number() over (order by location, name, phone) as employee_number
  from new_employees
)
insert into public.employees_base
  ("empId", name, role, phone, email, "joinDate", salary, status, location)
select
  'EMP' || pg_catalog.lpad(employee_number::text, 3, '0'),
  name, role, phone, email, join_date, salary, status, location
from numbered_employees
on conflict ("empId") do nothing;

drop table employee_roster_seed;

notify pgrst, 'reload schema';