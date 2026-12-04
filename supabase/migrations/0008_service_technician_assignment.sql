create table if not exists public.service_assignment_history (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  service_id uuid not null references public.services_base (id) on delete restrict,
  previous_technician_id uuid references public.employees_base (id) on delete restrict,
  technician_id uuid references public.employees_base (id) on delete restrict,
  assigned_by uuid not null references public.staff_profiles_base (id) on delete restrict,
  assignment_action text not null check (assignment_action in ('assigned', 'reassigned', 'unassigned')),
  assigned_at timestamptz not null default pg_catalog.clock_timestamp(),
  whatsapp_handoff_initiated_at timestamptz,
  check (assignment_action = 'unassigned' or technician_id is not null)
);

create index if not exists service_assignment_history_service_time_idx
  on public.service_assignment_history (service_id, assigned_at desc);

create index if not exists service_assignment_history_technician_idx
  on public.service_assignment_history (technician_id, assigned_at desc)
  where technician_id is not null;

alter table public.service_assignment_history enable row level security;

drop policy if exists "service_assignment_history_staff_read" on public.service_assignment_history;
create policy "service_assignment_history_staff_read" on public.service_assignment_history
  for select to authenticated
  using (public.staff_role(auth.uid()) in ('admin', 'service'));

revoke all on public.service_assignment_history from public, anon, authenticated;
grant select on public.service_assignment_history to authenticated;

create or replace function public.log_service_technician_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_technician_id uuid;
  v_assigned_by uuid;
  v_action text;
begin
  if tg_op = 'INSERT' then
    if new."technicianId" is null then return new; end if;
    v_previous_technician_id := null;
    v_assigned_by := coalesce(new."createdById", auth.uid());
    v_action := 'assigned';
  else
    if new."technicianId" is not distinct from old."technicianId" then return new; end if;
    v_previous_technician_id := old."technicianId";
    v_assigned_by := coalesce(new."updatedById", auth.uid());
    v_action := case when new."technicianId" is null then 'unassigned'
      when old."technicianId" is null then 'assigned'
      else 'reassigned' end;
  end if;

  if v_assigned_by is null then
    raise exception 'An authenticated staff member is required to change a technician assignment';
  end if;

  insert into public.service_assignment_history (
    service_id, previous_technician_id, technician_id, assigned_by, assignment_action
  ) values (
    new.id, v_previous_technician_id, new."technicianId", v_assigned_by, v_action
  );
  return new;
end;
$$;

revoke all on function public.log_service_technician_assignment() from public, anon, authenticated;

drop trigger if exists services_log_technician_assignment_trg on public.services_base;
create trigger services_log_technician_assignment_trg
  after insert or update of "technicianId" on public.services_base
  for each row execute function public.log_service_technician_assignment();

create or replace function public.assign_service_technician(
  p_service_id uuid,
  p_technician_id uuid,
  p_expected_technician_id uuid
)
returns table (
  service_id uuid,
  technician_id uuid,
  technician_name text,
  assigned_at timestamptz,
  updated_at timestamptz,
  history_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_service public.services_base;
  v_technician public.employees_base;
  v_history_technician_id uuid;
  v_assigned_at timestamptz;
  v_history_id uuid;
begin
  if public.staff_role(v_actor_id) is null
    or public.staff_role(v_actor_id) not in ('admin', 'service') then
    raise exception 'Not authorized to assign service technicians';
  end if;

  select * into v_service
  from public.services_base
  where id = p_service_id and "deletedAt" is null
  for update;
  if not found then raise exception 'Service ticket was not found or is no longer available'; end if;
  if v_service.status not in ('open', 'in-progress', 'urgent') then
    raise exception 'Only active service tickets can be assigned';
  end if;
  if v_service."technicianId" is distinct from p_expected_technician_id then
    raise exception 'This ticket assignment changed. Refresh the ticket and try again.';
  end if;

  select * into v_technician
  from public.employees_base
  where id = p_technician_id and role in ('technician', 'helper') and status = 'active';
  if not found then raise exception 'Select an active technician'; end if;

  if v_service."technicianId" is distinct from p_technician_id then
    update public.services_base
    set "technicianId" = v_technician.id,
        "technicianName" = v_technician.name
    where id = v_service.id
    returning * into v_service;

    select h.id, h.assigned_at, h.technician_id
      into v_history_id, v_assigned_at, v_history_technician_id
    from public.service_assignment_history h
    where h.service_id = v_service.id and h.technician_id = v_technician.id
    order by h.assigned_at desc, h.id desc
    limit 1;
  else
    select h.id, h.assigned_at, h.technician_id
      into v_history_id, v_assigned_at, v_history_technician_id
    from public.service_assignment_history h
    where h.service_id = v_service.id
    order by h.assigned_at desc, h.id desc
    limit 1;

    if v_history_id is null or v_history_technician_id is distinct from v_technician.id then
      insert into public.service_assignment_history (
        service_id, previous_technician_id, technician_id, assigned_by, assignment_action
      ) values (
        v_service.id, null, v_technician.id, v_actor_id, 'assigned'
      ) returning id, service_assignment_history.assigned_at
        into v_history_id, v_assigned_at;
    end if;
  end if;

  return query select v_service.id, v_technician.id, v_technician.name,
    v_assigned_at, v_service."updatedAt", v_history_id;
end;
$$;

revoke all on function public.assign_service_technician(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_service_technician(uuid, uuid, uuid) to authenticated;

create or replace function public.record_service_whatsapp_handoff(p_history_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handoff_at timestamptz;
begin
  if public.staff_role(auth.uid()) is null
    or public.staff_role(auth.uid()) not in ('admin', 'service') then
    raise exception 'Not authorized to record a WhatsApp handoff';
  end if;

  update public.service_assignment_history h
  set whatsapp_handoff_initiated_at = coalesce(h.whatsapp_handoff_initiated_at, pg_catalog.clock_timestamp())
  where h.id = p_history_id and h.technician_id is not null
    and exists (
      select 1 from public.services_base s
      where s.id = h.service_id and s."deletedAt" is null
    )
  returning h.whatsapp_handoff_initiated_at into v_handoff_at;

  if not found then raise exception 'Assignment history was not found'; end if;
  return v_handoff_at;
end;
$$;

revoke all on function public.record_service_whatsapp_handoff(uuid) from public, anon, authenticated;
grant execute on function public.record_service_whatsapp_handoff(uuid) to authenticated;

notify pgrst, 'reload schema';