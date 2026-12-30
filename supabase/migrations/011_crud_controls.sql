-- 011_crud_controls.sql
-- Safe edit / cancel / delete controls for owner & authorized managers.
-- Immutable audit log, original punch evidence, disbursed advance ledger, and
-- approved/paid payroll remain strictly protected.
set search_path = workforce, pg_catalog;

create or replace function public.dripzy(actor uuid, op text, p jsonb default '{}', via uuid default null)
returns jsonb language plpgsql security definer set search_path = workforce, pg_catalog as $$
declare
  m members; b uuid; org_id uuid; old_shift shifts; updated shifts;
  first_day date; last_day date; today date := (now() at time zone 'Asia/Kolkata')::date;
  response jsonb; before_value jsonb; after_value jsonb;
  emp employees; sal salaries; req requests; adv advances; per periods; pol policies; mgr members;
  eid uuid; d date; rid uuid; deleted_count int;
begin
  if op not in (
    'setup','branch_settings','branch_details','shift_settings','delete_shift',
    'delete_employee','delete_salary','delete_request','delete_advance',
    'delete_period','delete_policy','delete_manager','clear_notices',
    'estimate','context','punch'
  ) then
    return core_v1(actor, op, p, via);
  end if;

  select * into m from members where uid = actor and enabled for update;
  if not found then raise exception 'Access denied'; end if;
  b := m.branch;

  if op in ('context','punch') then
    if m.role <> 'staff' then raise exception 'Access denied'; end if;
    perform 1 from branches where id = b for update;
    response := core_v1(actor, op, p, via);
    if exists(
      select from daily
      where employee = m.employee
        and day = coalesce((response->>'day')::date, (p->>'day')::date)
        and (break_min is null or grace is null or cutoff is null)
    ) then
      raise exception 'Complete shift rules first';
    end if;
    return response;
  end if;

  if via is not null then
    raise exception 'Permission denied';
  end if;

  if not (
    m.role = 'owner'
    or (m.role = 'manager' and 'settings' = any(m.permissions) and op in ('branch_settings','shift_settings','delete_shift','clear_notices'))
    or (m.role = 'manager' and 'decide' = any(m.permissions) and op = 'delete_request')
  ) then
    raise exception 'Permission denied';
  end if;

  if op = 'setup' then
    if b is not null then raise exception 'Already configured'; end if;
    if exists(select from unnest(array['name','branch','address','opens','closes','wifi','shift','starts','ends']) k where nullif(trim(p->>k),'') is null) then
      raise exception 'Complete all business fields';
    end if;
    insert into organizations(name, timezone, currency) values(p->>'name', 'Asia/Kolkata', 'INR') returning id into org_id;
    insert into branches(org, name, address, headcount, opens, closes, wifi)
    values(org_id, p->>'branch', p->>'address', nullif(p->>'headcount','')::int, (p->>'opens')::time, (p->>'closes')::time, p->>'wifi') returning id into b;
    update members set branch = b where uid = actor;
    insert into gateways(branch) values(b);
    insert into shifts(branch, name, starts, ends, break_min, grace, cutoff, minimum)
    values(b, p->>'shift', (p->>'starts')::time, (p->>'ends')::time, nullif(p->>'break','')::int, nullif(p->>'grace','')::int,
           nullif(p->>'cutoff','')::int, nullif(p->>'minimum','')::int);
    after_value := p - 'address';
  else
    if b is null then raise exception 'Setup required'; end if;
    perform 1 from branches where id = b for update;

    if op = 'estimate' then
      first_day := coalesce((p->>'day')::date, today);
      last_day := (first_day + interval '1 month')::date - 1;
      if exists(
        select from daily
        where branch = b and day between first_day and last_day
          and (break_min is null or grace is null or cutoff is null)
      ) then
        raise exception 'Complete shift rules before payroll';
      end if;
      return core_v1(actor, op, p, via);

    elsif op = 'branch_settings' then
      if not (p ?& array['headcount','opens','closes']) then raise exception 'Incomplete branch settings'; end if;
      select jsonb_build_object('headcount', headcount, 'opens', opens, 'closes', closes) into before_value from branches where id = b;
      update branches set headcount = nullif(p->>'headcount','')::int, opens = (p->>'opens')::time, closes = (p->>'closes')::time
      where id = b
      returning jsonb_build_object('headcount', headcount, 'opens', opens, 'closes', closes) into after_value;

    elsif op = 'branch_details' then
      if nullif(trim(p->>'name'),'') is null or nullif(trim(p->>'address'),'') is null or nullif(trim(p->>'wifi'),'') is null then
        raise exception 'Complete branch name, address and Wi-Fi';
      end if;
      select jsonb_build_object('name', name, 'address', address, 'wifi', wifi) into before_value from branches where id = b;
      update branches set name = trim(p->>'name'), address = trim(p->>'address'), wifi = trim(p->>'wifi')
      where id = b
      returning jsonb_build_object('name', name, 'address', address, 'wifi', wifi) into after_value;

    elsif op = 'delete_shift' then
      select * into old_shift from shifts where branch = b and id = (p->>'shiftId')::uuid for update;
      if not found then raise exception 'Unknown shift'; end if;
      if (select count(*) from shifts where branch = b) <= 1 then
        raise exception 'Keep at least one shift';
      end if;
      if exists(select 1 from employees where shift = old_shift.id) then
        raise exception 'Reassign staff before deleting this shift';
      end if;
      if exists(
        select 1 from assignments a
        where a.shift = old_shift.id
          and (
            exists(select 1 from events v where v.employee = a.employee and v.day = a.day)
            or exists(select 1 from corrections c where c.employee = a.employee and c.day = a.day)
          )
      ) then
        raise exception 'Shift is assigned on the roster with recorded attendance';
      end if;
      before_value := to_jsonb(old_shift);
      delete from assignments where shift = old_shift.id;
      delete from shifts where id = old_shift.id;
      after_value := null;

    elsif op = 'shift_settings' then
      select * into old_shift from shifts where branch = b and id = (p->>'shiftId')::uuid for update;
      if not found then raise exception 'Unknown shift'; end if;
      if not (p ?& array['shift','starts','ends','break','grace','cutoff','minimum']) or nullif(trim(p->>'shift'),'') is null then
        raise exception 'Incomplete shift settings';
      end if;
      before_value := to_jsonb(old_shift);
      if old_shift.break_min is not null and old_shift.grace is not null and old_shift.cutoff is not null then
        update assignments a set saved_rules = before_value where a.shift = old_shift.id and a.saved_rules is null and (
          a.day < today or exists(select from events v where v.employee = a.employee and v.day = a.day)
          or exists(select from corrections c where c.employee = a.employee and c.day = a.day));
      end if;
      update shifts set name = trim(p->>'shift'), starts = (p->>'starts')::time, ends = (p->>'ends')::time,
        break_min = nullif(p->>'break','')::int, grace = nullif(p->>'grace','')::int, cutoff = nullif(p->>'cutoff','')::int,
        minimum = nullif(p->>'minimum','')::int where id = old_shift.id returning * into updated;
      after_value := to_jsonb(updated);
      update periods set stage = 'Superseded' where branch = b and stage = 'Draft' and exists(
        select from assignments a where a.shift = updated.id and a.saved_rules is null and a.day between periods.first_day and periods.last_day);

    elsif op = 'delete_employee' then
      eid := (p->>'employee')::uuid;
      select * into emp from employees where branch = b and id = eid for update;
      if not found then raise exception 'Unknown employee'; end if;
      if exists(select 1 from events where employee = eid)
         or exists(select 1 from corrections where employee = eid)
         or exists(select 1 from calculations where employee = eid)
         or exists(select 1 from payments where employee = eid)
         or exists(select 1 from ledger l join advances a on a.id = l.advance where a.employee = eid) then
        raise exception 'Cannot delete employee with attendance, advance ledger, or payroll history. Set status to Resigned or Inactive instead.';
      end if;
      before_value := jsonb_build_object('code', emp.code, 'name', emp.name, 'position', emp.position, 'status', emp.status);
      delete from notices where employee = eid;
      delete from time_off where employee = eid;
      delete from advances where employee = eid;
      delete from requests where employee = eid;
      delete from assignments where employee = eid;
      delete from salaries where employee = eid;
      delete from identity_checks where employee = eid;
      delete from credentials where uid in (select uid from members where employee = eid);
      delete from members where employee = eid;
      delete from employees where id = eid;
      after_value := null;

    elsif op = 'delete_salary' then
      eid := (p->>'employee')::uuid;
      d := (p->>'day')::date;
      if not exists(select 1 from employees where branch = b and id = eid) then raise exception 'Unknown employee'; end if;
      select * into sal from salaries where employee = eid and effective = d for update;
      if not found then raise exception 'Salary entry not found'; end if;
      if exists(select 1 from periods pr where pr.branch = b and pr.stage in ('Approved','Paid') and pr.last_day >= d) then
        raise exception 'Cannot delete salary affecting approved or paid payroll';
      end if;
      before_value := to_jsonb(sal);
      delete from salaries where employee = eid and effective = d;
      after_value := null;

    elsif op = 'delete_request' then
      rid := (p->>'id')::uuid;
      select * into req from requests where id = rid and employee in (select id from employees where branch = b) for update;
      if not found then raise exception 'Request unavailable'; end if;
      if req.kind = 'Advance' and m.role <> 'owner' then raise exception 'Permission denied'; end if;
      if req.status = 'Pending' then
        if req.kind <> 'Advance' then perform assert_open(b, req.first_day, req.last_day); end if;
        before_value := to_jsonb(req);
        delete from requests where id = rid;
        after_value := null;
      elsif req.status = 'Approved' and req.kind in ('Week off','Planned leave','Unplanned leave') then
        perform assert_open(b, req.first_day, req.last_day);
        before_value := to_jsonb(req);
        delete from time_off where request = rid;
        delete from requests where id = rid;
        after_value := null;
      elsif req.status = 'Approved' and req.kind = 'Advance' then
        select * into adv from advances where request = rid for update;
        if found and exists(select 1 from ledger where advance = adv.id) then
          raise exception 'Cannot delete disbursed advance';
        end if;
        before_value := to_jsonb(req);
        if found then delete from advances where id = adv.id; end if;
        delete from requests where id = rid;
        after_value := null;
      else
        raise exception 'Only pending requests or unlocked approved time off can be removed';
      end if;

    elsif op = 'delete_advance' then
      rid := (p->>'id')::uuid;
      select * into adv from advances where id = rid and employee in (select id from employees where branch = b) for update;
      if not found then raise exception 'Advance not found'; end if;
      if exists(select 1 from ledger where advance = rid) then
        raise exception 'Cannot delete disbursed advance';
      end if;
      before_value := to_jsonb(adv);
      delete from advances where id = rid;
      delete from requests where id = adv.request;
      after_value := null;

    elsif op = 'delete_period' then
      rid := (p->>'id')::uuid;
      select * into per from periods where id = rid and branch = b for update;
      if not found then raise exception 'Unknown cycle'; end if;
      if per.stage <> 'Draft' then
        raise exception 'Only draft payroll cycles can be deleted';
      end if;
      before_value := to_jsonb(per);
      delete from lines where period = rid;
      delete from calculations where period = rid;
      delete from periods where id = rid;
      after_value := null;

    elsif op = 'delete_policy' then
      rid := (p->>'id')::uuid;
      select * into pol from policies where id = rid and branch = b for update;
      if not found then raise exception 'Policy not found'; end if;
      if exists(select 1 from periods where policy = rid) then
        raise exception 'Policy is used by a payroll cycle';
      end if;
      before_value := to_jsonb(pol);
      delete from policies where id = rid;
      after_value := null;

    elsif op = 'delete_manager' then
      select * into mgr from members where uid = (p->>'uid')::uuid and branch = b and role = 'manager' for update;
      if not found then raise exception 'Manager not found'; end if;
      before_value := jsonb_build_object('uid', mgr.uid, 'role', mgr.role, 'permissions', mgr.permissions, 'enabled', mgr.enabled);
      delete from members where uid = mgr.uid;
      after_value := null;

    elsif op = 'clear_notices' then
      delete from notices where branch = b and employee is null;
      get diagnostics deleted_count = row_count;
      before_value := jsonb_build_object('cleared', deleted_count);
      after_value := null;
    end if;
  end if;

  insert into audit(branch, actor, action, detail)
  values(b, actor, op, jsonb_build_object('before', before_value, 'after', after_value));
  return '{}';
end $$;

revoke all on function public.dripzy(uuid, text, jsonb, uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.dripzy(uuid, text, jsonb, uuid) from anon, authenticated;
    grant execute on function public.dripzy(uuid, text, jsonb, uuid) to service_role;
  end if;
end $$;

reset search_path;
