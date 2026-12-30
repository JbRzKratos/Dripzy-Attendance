-- 012_complete_features.sql
-- Adds:
--   #2  cancel_request (staff cancels own Pending request)
--   #4  account_action 'change_password' (staff rotates own password)
--   #6  Hide Draft payroll cycles from staff snapshot
--   #11 employee_documents table + add_document / delete_document / document_url
--   #12 delete_correction (undo mistaken manual attendance correction, preserving raw punches)
--   #13 clear_time_off (clear Week off / Leave directly from roster cell if period open)
--   FCM device_tokens table + register_push_token / unregister_push_token
set search_path = workforce, pg_catalog;

create table if not exists employee_documents (
  id uuid primary key default gen_random_uuid(),
  employee uuid not null references employees on delete cascade,
  kind text not null check (kind in ('Profile photo','ID proof','Contract','Other')),
  filename text not null check (trim(filename) <> ''),
  mime text not null check (mime in ('image/jpeg','image/png','application/pdf')),
  path text unique not null,
  bytes int not null check (bytes between 1 and 2097152),
  uploaded_by uuid not null references members,
  created timestamptz not null default now()
);
create index if not exists employee_documents_emp_idx on employee_documents(employee, created desc);
alter table employee_documents enable row level security;

create table if not exists device_tokens (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null references members on delete cascade,
  branch uuid not null references branches on delete cascade,
  role text not null check (role in ('owner','manager','staff')),
  token text not null unique check (length(token) between 20 and 512),
  platform text not null default 'android' check (platform in ('android','web','ios')),
  updated_at timestamptz not null default now()
);
create index if not exists device_tokens_branch_idx on device_tokens(branch, role);
alter table device_tokens enable row level security;

-- Extend account_action with 'change_password' (gateway verifies current scrypt hash before calling).
create or replace function public.account_action(
  g uuid, action text, code_input text, token_hash text, new_hash text, admin_id uuid
) returns jsonb language plpgsql security definer set search_path = workforce, pg_catalog as $$
declare u uuid; e employees; c credentials; b uuid;
begin
  if action = 'invite' then
    select branch into b from members where uid = admin_id and role = 'owner' and enabled;
  else
    select branch into b from gateways where id = g and enabled;
  end if;
  if b is null then raise exception 'Access denied'; end if;
  select * into e from employees where code = code_input and status = 'Active' and branch = b for update;
  if not found then raise exception 'Invalid credentials'; end if;
  select uid into u from members where employee = e.id and role = 'staff';
  if action = 'invite' then
    if u is null then
      insert into members(uid, role, branch, employee) values(gen_random_uuid(), 'staff', b, e.id) returning uid into u;
    else
      update members set enabled = true where uid = u;
    end if;
    insert into credentials(uid, activation, expires) values(u, token_hash, now() + interval '15 minutes')
    on conflict(uid) do update set activation = excluded.activation, expires = excluded.expires, password_hash = null;
    insert into audit(branch, actor, action, detail) values(b, admin_id, 'invite', jsonb_build_object('code', code_input));
    return '{}';
  end if;
  select * into c from credentials where uid = u for update;
  if not found or not exists(select from members where uid = u and enabled) then raise exception 'Invalid credentials'; end if;
  if action = 'activate' and c.expires > now() and token_hash = c.activation and new_hash is not null then
    update credentials set password_hash = new_hash, activation = null, expires = null where uid = u;
    return jsonb_build_object('uid', u);
  elsif action = 'login' and c.password_hash is not null then
    return jsonb_build_object('uid', u, 'hash', c.password_hash);
  elsif action = 'change_password' and c.password_hash is not null and new_hash is not null then
    update credentials set password_hash = new_hash where uid = u;
    insert into audit(branch, actor, action, detail) values(b, u, 'change_password', jsonb_build_object('code', code_input));
    return jsonb_build_object('uid', u, 'ok', true);
  end if;
  raise exception 'Invalid credentials';
end $$;

revoke all on function public.account_action(uuid, text, text, text, text, uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.account_action(uuid, text, text, text, text, uuid) from anon, authenticated;
    grant execute on function public.account_action(uuid, text, text, text, text, uuid) to service_role;
  end if;
end $$;

create or replace function public.dripzy(actor uuid, op text, p jsonb default '{}', via uuid default null)
returns jsonb language plpgsql security definer set search_path = workforce, pg_catalog as $$
declare
  m members; b uuid; org_id uuid; old_shift shifts; updated shifts;
  first_day date; last_day date; today date := (now() at time zone 'Asia/Kolkata')::date;
  response jsonb; before_value jsonb; after_value jsonb;
  emp employees; sal salaries; req requests; adv advances; per periods; pol policies; mgr members;
  corr corrections; toff time_off; doc_row employee_documents;
  eid uuid; d date; rid uuid; deleted_count int; doc_list jsonb;
begin
  if op not in (
    'snapshot','setup','branch_settings','branch_details','shift_settings','delete_shift',
    'delete_employee','delete_salary','delete_request','cancel_request','delete_advance',
    'delete_period','delete_policy','delete_manager','clear_notices',
    'delete_correction','clear_time_off',
    'add_document','delete_document','document_url',
    'register_push_token','unregister_push_token',
    'estimate','context','punch'
  ) then
    return core_v1(actor, op, p, via);
  end if;

  select * into m from members where uid = actor and enabled for update;
  if not found then raise exception 'Access denied'; end if;
  b := m.branch;

  -- Intercept snapshot to hide Draft payslips from staff (#6) and include documents metadata (#11).
  if op = 'snapshot' then
    response := core_v1(actor, op, p, via);
    if response ? 'setup' then return response; end if;
    if m.role = 'staff' then
      response := jsonb_set(
        response,
        '{payroll}',
        coalesce((
          select jsonb_agg(elem)
          from jsonb_array_elements(coalesce(response->'payroll', '[]'::jsonb)) elem
          where elem->>'stage' in ('Approved','Paid')
        ), '[]'::jsonb)
      );
    elsif m.role = 'owner' then
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', ed.id,
        'employee', ed.employee,
        'kind', ed.kind,
        'filename', ed.filename,
        'mime', ed.mime,
        'bytes', ed.bytes,
        'created', ed.created
      ) order by ed.created desc), '[]'::jsonb)
      into doc_list
      from employee_documents ed
      join employees e on e.id = ed.employee
      where e.branch = b;
      response := jsonb_set(response, '{documents}', doc_list);
    end if;
    return response;
  end if;

  -- Staff-only gateway operations
  if op in ('context','punch','cancel_request') then
    if m.role <> 'staff' then raise exception 'Access denied'; end if;
    if via is null or not exists(select from gateways where id = via and branch = b and enabled) then
      raise exception 'Staff network or account unavailable';
    end if;
    perform 1 from branches where id = b for update;
    if op in ('context','punch') then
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
    else
      -- #2 cancel_request: staff cancels their own Pending request only.
      rid := (p->>'id')::uuid;
      select * into req from requests where id = rid and employee = m.employee for update;
      if not found then raise exception 'Request unavailable'; end if;
      if req.status <> 'Pending' then raise exception 'Only pending requests can be canceled'; end if;
      before_value := to_jsonb(req);
      delete from requests where id = rid;
      after_value := null;
      insert into audit(branch, actor, action, detail)
      values(b, actor, op, jsonb_build_object('before', before_value, 'after', after_value));
      return '{}';
    end if;
  end if;

  -- Push token registration allowed for staff (via gateway) and owner/manager (remotely).
  if op in ('register_push_token','unregister_push_token') then
    if m.role = 'staff' and (via is null or not exists(select from gateways where id = via and branch = b and enabled)) then
      raise exception 'Staff network or account unavailable';
    end if;
    if b is null then raise exception 'Setup required'; end if;
    if nullif(trim(p->>'token'),'') is null or length(p->>'token') < 20 then
      raise exception 'Invalid push token';
    end if;
    if op = 'register_push_token' then
      insert into device_tokens(uid, branch, role, token, platform, updated_at)
      values(actor, b, m.role, p->>'token', coalesce(nullif(p->>'platform',''), 'android'), now())
      on conflict(token) do update set uid = excluded.uid, branch = excluded.branch, role = excluded.role, platform = excluded.platform, updated_at = now();
    else
      delete from device_tokens where token = p->>'token' and uid = actor;
    end if;
    return '{"ok":true}'::jsonb;
  end if;

  if via is not null then
    raise exception 'Permission denied';
  end if;

  if not (
    m.role = 'owner'
    or (m.role = 'manager' and 'settings' = any(m.permissions) and op in ('branch_settings','shift_settings','delete_shift','clear_notices'))
    or (m.role = 'manager' and 'decide' = any(m.permissions) and op in ('delete_request','clear_time_off'))
    or (m.role = 'manager' and 'assign' = any(m.permissions) and op = 'clear_time_off')
    or (m.role = 'manager' and 'correct' = any(m.permissions) and op = 'delete_correction')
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
      delete from employee_documents where employee = eid;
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

    elsif op = 'delete_correction' then
      -- #12 Undo latest mistaken manual attendance correction (raw punches remain intact).
      eid := (p->>'employee')::uuid;
      d := (p->>'day')::date;
      if not exists(select 1 from employees where branch = b and id = eid) then raise exception 'Unknown employee'; end if;
      perform assert_open(b, d, d);
      select * into corr from corrections where employee = eid and day = d order by id desc limit 1 for update;
      if not found then raise exception 'No correction found for this day'; end if;
      before_value := to_jsonb(corr);
      delete from corrections where id = corr.id;
      after_value := null;

    elsif op = 'clear_time_off' then
      -- #13 Clear Week off / Leave directly from roster cell when payroll is unlocked.
      eid := (p->>'employee')::uuid;
      d := (p->>'day')::date;
      if not exists(select 1 from employees where branch = b and id = eid) then raise exception 'Unknown employee'; end if;
      perform assert_open(b, d, d);
      select * into toff from time_off where employee = eid and day = d for update;
      if not found then raise exception 'No time off scheduled for this day'; end if;
      before_value := to_jsonb(toff);
      delete from time_off where employee = eid and day = d;
      if not exists(select 1 from time_off where request = toff.request) then
        delete from requests where id = toff.request and status = 'Approved';
      end if;
      after_value := null;

    elsif op = 'add_document' then
      -- #11 Employee photo / ID document metadata (file already stored in private R2/Supabase bucket).
      eid := (p->>'employee')::uuid;
      if not exists(select 1 from employees where branch = b and id = eid) then raise exception 'Unknown employee'; end if;
      insert into employee_documents(employee, kind, filename, mime, path, bytes, uploaded_by)
      values(eid, p->>'kind', left(trim(p->>'filename'), 140), p->>'mime', p->>'path', (p->>'bytes')::int, actor)
      returning * into doc_row;
      before_value := null;
      after_value := jsonb_build_object('id', doc_row.id, 'employee', doc_row.employee, 'kind', doc_row.kind, 'filename', doc_row.filename, 'bytes', doc_row.bytes);
      insert into audit(branch, actor, action, detail) values(b, actor, op, jsonb_build_object('before', before_value, 'after', after_value));
      return jsonb_build_object('id', doc_row.id, 'path', doc_row.path);

    elsif op = 'delete_document' then
      rid := (p->>'id')::uuid;
      select ed.* into doc_row from employee_documents ed join employees e on e.id = ed.employee where ed.id = rid and e.branch = b for update;
      if not found then raise exception 'Document not found'; end if;
      before_value := jsonb_build_object('id', doc_row.id, 'employee', doc_row.employee, 'kind', doc_row.kind, 'filename', doc_row.filename);
      delete from employee_documents where id = rid;
      after_value := null;

    elsif op = 'document_url' then
      rid := (p->>'id')::uuid;
      select ed.* into doc_row from employee_documents ed join employees e on e.id = ed.employee where ed.id = rid and e.branch = b;
      if not found then raise exception 'Document not found'; end if;
      return jsonb_build_object('path', doc_row.path, 'mime', doc_row.mime, 'filename', doc_row.filename);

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
