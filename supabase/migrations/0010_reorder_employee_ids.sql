begin;

do $$
declare
  deleted_count integer;
begin
  delete from public.employees_base employee
  using (values
    ('Lakshmi Kamala', '+91 9666519999'),
    ('Sesha Reddy', '+91 9121424888'),
    ('Annapurna', '+91 9666519999'),
    ('Hema Latha', '+91 7799810777'),
    ('Prasad', '+91 7799210777'),
    ('Ravi', '+91 9032281559'),
    ('Chalapathi', '+91 8886771333'),
    ('Ajith', '+91 9154242341'),
    ('Krishna', '+91 9951317284'),
    ('Appanna', '+91 9346155242'),
    ('Anand', '+91 7075123859'),
    ('Suresh', '+91 7032351048'),
    ('Veera Babu', '+91 9912698182'),
    ('Raghava', '+91 9603070465'),
    ('Kumar', '+91 8919383943')
  ) as roster(name, phone)
  where employee.name = roster.name
    and employee.email = 'balatripuraarcade@gmail.com'
    and pg_catalog.right(pg_catalog.regexp_replace(employee.phone, '[^0-9]', '', 'g'), 10)
      = pg_catalog.right(pg_catalog.regexp_replace(roster.phone, '[^0-9]', '', 'g'), 10);

  get diagnostics deleted_count = row_count;
  if deleted_count <> 15 then
    raise exception 'Expected to replace exactly 15 roster rows; deleted %', deleted_count;
  end if;

  insert into public.employees_base
    ("empId", name, role, phone, email, "joinDate", salary, status, location)
  values
    ('EMP005', 'Lakshmi Kamala', 'proprietor', '+91 9666519999', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP006', 'Sesha Reddy', 'business-manager', '+91 9121424888', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP007', 'Annapurna', 'head-of-marketing', '+91 9666519999', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP008', 'Hema Latha', 'manager', '+91 7799810777', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP009', 'Prasad', 'stock-manager', '+91 7799210777', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP010', 'Ravi', 'receptionist', '+91 9032281559', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP011', 'Chalapathi', 'technician', '+91 8886771333', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP012', 'Ajith', 'technician', '+91 9154242341', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP013', 'Krishna', 'technician', '+91 9951317284', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP014', 'Appanna', 'service', '+91 9346155242', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP015', 'Anand', 'helper', '+91 7075123859', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP016', 'Suresh', 'helper', '+91 7032351048', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'Bala Tripura Arcade'),
    ('EMP017', 'Veera Babu', 'manager', '+91 9912698182', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'KSR Electronics'),
    ('EMP018', 'Raghava', 'stock-manager', '+91 9603070465', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'KSR Electronics'),
    ('EMP019', 'Kumar', 'sales', '+91 8919383943', 'balatripuraarcade@gmail.com', date '2008-01-01', 0, 'active', 'KSR Electronics');
end;
$$;

commit;