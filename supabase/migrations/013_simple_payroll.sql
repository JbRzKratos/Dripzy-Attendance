-- 013_simple_payroll.sql
-- Small-cafe friendly payroll:
--   1. quick_payroll: runs monthly Draft payroll cleanly for every salaried employee
--      using real attendance (paid week offs, rotational shifts, unpaid leave, half days,
--      advances). Incomplete/unreviewed days set needsReview=true instead of crashing.
--   2. override_calculation: owner manually edits ANY field on a Draft payslip
--      (role, attendance counts, base, allowance, OT, bonus, leave deduction, advance,
--      statutory, other deduction, net) with immutable audit trail.
--   3. approve: sends clear per-employee payslip notification with formatted Net Pay.
set search_path = workforce, pg_catalog;

create or replace function public.dripzy(actor uuid, op text, p jsonb default '{}', via uuid default null)
returns jsonb language plpgsql security definer set search_path = workforce, pg_catalog as $$
declare
  m members; b uuid; org_id uuid; old_shift shifts; updated shifts;
  cyc_start date; cyc_end date; today date := (now() at time zone 'Asia/Kolkata')::date;
  response jsonb; before_value jsonb; after_value jsonb;
  emp employees; sal salaries; req requests; adv advances; per periods; pol policies; mgr members;
  corr corrections; toff time_off; doc_row employee_documents; calc calculations;
  eid uuid; d date; rid uuid; deleted_count int; doc_list jsonb;
  -- quick_payroll / override_calculation locals
  pol_s jsonb; pid uuid; att_row record; cyc_days int; div_days int; emp_days int;
  daily_rate numeric; g_amt bigint; d_amt bigint; ot_amt bigint; adv_amt bigint;
  bon_amt bigint; stat_amt bigint; adj_amt bigint; allow_amt bigint; net_amt bigint;
  contract_amt bigint; dues_map jsonb; skipped jsonb := '[]'::jsonb; built int := 0;
  adv_rec record; remain_adv bigint; alloc bigint; unrec int;
  needs_rev boolean; new_details jsonb; calc_reason text;
  ev_pos text; c_days int; c_sched int; c_pres int; c_offs int; c_paid int; c_unpaid int; c_abs int; c_half int;
begin
  if op not in (
    'snapshot','setup','branch_settings','branch_details','shift_settings','delete_shift',
    'delete_employee','delete_salary','delete_request','cancel_request','delete_advance',
    'delete_period','delete_policy','delete_manager','clear_notices',
    'delete_correction','clear_time_off',
    'add_document','delete_document','document_url',
    'register_push_token','unregister_push_token',
    'estimate','quick_payroll','override_calculation','approve',
    'context','punch'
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
      cyc_start := coalesce((p->>'day')::date, today);
      cyc_end := (cyc_start + interval '1 month')::date - 1;
      if exists(
        select from daily
        where branch = b and day between cyc_start and cyc_end
          and (break_min is null or grace is null or cutoff is null)
      ) then
        raise exception 'Complete shift rules before payroll';
      end if;
      return core_v1(actor, op, p, via);

    elsif op = 'quick_payroll' then
      -- Default to previous month's 1st day (payroll date is the 1st of every month).
      cyc_start := coalesce(
        nullif(p->>'day','')::date,
        (date_trunc('month', today) - interval '1 month')::date
      );
      cyc_end := (cyc_start + interval '1 month')::date - 1;
      if extract(day from cyc_start) <> 1 then
        cyc_start := date_trunc('month', cyc_start)::date;
        cyc_end := (cyc_start + interval '1 month')::date - 1;
      end if;

      select * into pol from policies
      where branch = b and effective <= cyc_start
      order by effective desc limit 1;
      if not found then
        select * into pol from policies
        where branch = b and effective <= cyc_end
        order by effective desc limit 1;
      end if;
      if not found then
        raise exception 'Save your simple payroll policy in Settings first';
      end if;
      pol_s := pol.settings;
      perform validate_policy(pol_s);

      perform assert_open(b, cyc_start, cyc_end);
      insert into periods(branch, first_day, last_day, policy)
      values(b, cyc_start, cyc_end, pol.id)
      returning id into pid;

      cyc_days := cyc_end - cyc_start + 1;

      for emp in
        select * from employees
        where branch = b and joined <= cyc_end and coalesce(ended, cyc_end) >= cyc_start
        order by name
      loop
        select * into sal from salaries
        where employee = emp.id and effective <= cyc_end
        order by effective desc limit 1;

        if not found then
          skipped := skipped || jsonb_build_array(jsonb_build_object('code', emp.code, 'name', emp.name, 'reason', 'No salary set'));
          continue;
        end if;

        built := built + 1;
        emp_days := least(cyc_end, coalesce(emp.ended, cyc_end)) - greatest(cyc_start, emp.joined) + 1;

        select
          count(*)::int cnt,
          count(*) filter (where status = 'Week off')::int offs,
          count(*) filter (where status = 'Absent')::int absent,
          count(*) filter (where status = 'Paid leave')::int paid,
          count(*) filter (where status in ('Unpaid leave','Unplanned leave'))::int unpaid,
          count(*) filter (where status = 'Half day')::int half,
          count(*) filter (where status in ('Manual','Present','Late'))::int present,
          coalesce(sum(greatest(0, coalesce(minutes, 0) - (pol_s->>'hours')::int)) filter (where status in ('Manual','Present','Late')), 0)::int overtime,
          count(*) filter (where status in ('Scheduled','Provisional absence','Missing check out','Pending verification','Early checkout','Rules pending'))::int unresolved
        into att_row
        from daily
        where employee = emp.id
          and day between greatest(cyc_start, emp.joined) and least(cyc_end, coalesce(emp.ended, cyc_end));

        unrec := greatest(0, emp_days - att_row.cnt) + att_row.unresolved;
        needs_rev := unrec > 0 or exists(
          select 1 from requests r
          where r.employee = emp.id and r.status = 'Pending'
            and r.first_day <= cyc_end and r.last_day >= cyc_start and r.kind <> 'Advance'
        );

        div_days := case pol_s->>'divisor'
          when 'Calendar' then cyc_days
          when 'Fixed' then coalesce((pol_s->>'fixed')::int, 30)
          else greatest(1, emp_days - att_row.offs)
        end;

        daily_rate := case sal.basis when 'Daily' then sal.base else sal.base::numeric / greatest(1, div_days) end;
        g_amt := case sal.basis
          when 'Daily' then sal.base * emp_days
          else round(sal.base::numeric * emp_days / greatest(1, cyc_days))
        end;
        d_amt := round(daily_rate * (att_row.absent + att_row.unpaid + att_row.half * 0.5 + case when pol_s->>'off' = 'Paid' then 0 else att_row.offs end));
        if d_amt > g_amt then d_amt := g_amt; end if;

        ot_amt := case
          when pol_s->>'overtime' = 'Daily' and coalesce((pol_s->>'hours')::int, 0) > 0
            then round(daily_rate * att_row.overtime * coalesce((pol_s->>'otRate')::int, 0) / (100.0 * (pol_s->>'hours')::int))
          else 0
        end;

        allow_amt := coalesce(sal.allowance, 0);
        bon_amt := 0;
        stat_amt := 0;
        adj_amt := 0;

        select coalesce(sum(least(outstanding, installment)), 0)::bigint,
               coalesce(jsonb_object_agg(id, least(outstanding, installment)), '{}'::jsonb)
        into adv_amt, dues_map
        from balances
        where employee = emp.id and disbursed <= cyc_end and due <= cyc_end and outstanding > 0;

        -- Never auto-deduct more than available earnings; owner can edit manually anytime.
        if adv_amt > (g_amt - d_amt + ot_amt + allow_amt) then
          adv_amt := greatest(0, g_amt - d_amt + ot_amt + allow_amt);
          needs_rev := true;
          dues_map := '{}'::jsonb;
          remain_adv := adv_amt;
          for adv_rec in
            select id, least(outstanding, installment) as amt
            from balances
            where employee = emp.id and disbursed <= cyc_end and due <= cyc_end and outstanding > 0
            order by due, id
          loop
            exit when remain_adv <= 0;
            alloc := least(remain_adv, adv_rec.amt);
            dues_map := jsonb_set(dues_map, array[adv_rec.id::text], to_jsonb(alloc));
            remain_adv := remain_adv - alloc;
          end loop;
        end if;

        net_amt := greatest(0, g_amt - d_amt + ot_amt + allow_amt + bon_amt - adv_amt - stat_amt - adj_amt);
        if pol_s->>'rounding' = 'Rupee' then
          net_amt := round(net_amt::numeric / 100) * 100;
        end if;

        new_details := jsonb_build_object(
          'position', emp.position,
          'contract', sal.base,
          'basis', sal.basis,
          'days', cyc_days,
          'cnt', emp_days,
          'scheduled', greatest(0, emp_days - att_row.offs),
          'present', att_row.present,
          'offs', att_row.offs,
          'paid', att_row.paid,
          'unpaid', att_row.unpaid,
          'absent', att_row.absent,
          'half', att_row.half,
          'overtime', att_row.overtime,
          'unrecorded', unrec,
          'needsReview', needs_rev,
          'manualOverride', false,
          'gross', g_amt,
          'deduction', d_amt,
          'ot', ot_amt,
          'allowance', allow_amt,
          'bonus', bon_amt,
          'statutory', stat_amt,
          'adjustment', adj_amt,
          'advance', adv_amt,
          'dues', dues_map
        );

        insert into calculations(period, employee, details, net)
        values(pid, emp.id, new_details, net_amt);

        insert into lines(period, employee, label, amount) values
          (pid, emp.id, 'Base', g_amt),
          (pid, emp.id, 'Attendance', -d_amt),
          (pid, emp.id, 'Overtime', ot_amt),
          (pid, emp.id, 'Allowance', allow_amt),
          (pid, emp.id, 'Bonus', bon_amt),
          (pid, emp.id, 'Statutory', -stat_amt),
          (pid, emp.id, 'Other', -adj_amt),
          (pid, emp.id, 'Advances', -adv_amt),
          (pid, emp.id, 'Rounding', net_amt - (g_amt - d_amt + ot_amt + allow_amt + bon_amt - adv_amt - stat_amt - adj_amt));
      end loop;

      if built = 0 then
        delete from periods where id = pid;
        raise exception 'No employees with a salary found for this month. Set employee salaries first.';
      end if;

      insert into audit(branch, actor, action, detail)
      values(b, actor, op, jsonb_build_object('period', pid, 'start', cyc_start, 'end', cyc_end, 'employees', built, 'skipped', skipped));
      return jsonb_build_object('period', pid, 'employees', built, 'skipped', skipped);

    elsif op = 'override_calculation' then
      pid := (p->>'period')::uuid;
      eid := (p->>'employee')::uuid;
      calc_reason := nullif(trim(p->>'reason'), '');
      if calc_reason is null then
        raise exception 'Enter a short reason for this manual edit';
      end if;
      select * into per from periods where id = pid and branch = b for update;
      if not found then raise exception 'Unknown cycle'; end if;
      if per.stage <> 'Draft' then
        raise exception 'Only draft payslips can be edited. Reopen the cycle first.';
      end if;
      select * into calc from calculations where period = pid and employee = eid for update;
      if not found then raise exception 'Payslip not found'; end if;

      before_value := jsonb_build_object('details', calc.details, 'net', calc.net);

      ev_pos := coalesce(nullif(trim(p->>'position'), ''), calc.details->>'position');
      contract_amt := coalesce(nullif(p->>'contract', '')::bigint, (calc.details->>'contract')::bigint, 0);
      g_amt := coalesce(nullif(p->>'gross', '')::bigint, (calc.details->>'gross')::bigint, 0);
      allow_amt := coalesce(nullif(p->>'allowance', '')::bigint, (calc.details->>'allowance')::bigint, 0);
      ot_amt := coalesce(nullif(p->>'ot', '')::bigint, (calc.details->>'ot')::bigint, 0);
      bon_amt := coalesce(nullif(p->>'bonus', '')::bigint, (calc.details->>'bonus')::bigint, 0);
      d_amt := coalesce(nullif(p->>'deduction', '')::bigint, (calc.details->>'deduction')::bigint, 0);
      adv_amt := coalesce(nullif(p->>'advance', '')::bigint, (calc.details->>'advance')::bigint, 0);
      stat_amt := coalesce(nullif(p->>'statutory', '')::bigint, (calc.details->>'statutory')::bigint, 0);
      adj_amt := coalesce(nullif(p->>'adjustment', '')::bigint, (calc.details->>'adjustment')::bigint, 0);

      if least(contract_amt, g_amt, allow_amt, ot_amt, bon_amt, d_amt, adv_amt, stat_amt, adj_amt) < 0 then
        raise exception 'Amounts cannot be negative';
      end if;

      -- Validate & allocate advance recovery FIFO against outstanding disbursed advances.
      dues_map := '{}'::jsonb;
      if adv_amt > 0 then
        remain_adv := adv_amt;
        for adv_rec in
          select id, outstanding from balances
          where employee = eid and disbursed is not null and outstanding > 0
          order by due, id
        loop
          exit when remain_adv <= 0;
          alloc := least(remain_adv, adv_rec.outstanding);
          dues_map := jsonb_set(dues_map, array[adv_rec.id::text], to_jsonb(alloc));
          remain_adv := remain_adv - alloc;
        end loop;
        if remain_adv > 0 then
          raise exception 'Advance deduction exceeds outstanding advance balance';
        end if;
      end if;

      c_days := coalesce(nullif(p->>'days', '')::int, (calc.details->>'days')::int);
      c_sched := coalesce(nullif(p->>'scheduled', '')::int, (calc.details->>'scheduled')::int);
      c_pres := coalesce(nullif(p->>'present', '')::int, (calc.details->>'present')::int);
      c_offs := coalesce(nullif(p->>'offs', '')::int, (calc.details->>'offs')::int);
      c_paid := coalesce(nullif(p->>'paid', '')::int, (calc.details->>'paid')::int, 0);
      c_unpaid := coalesce(nullif(p->>'unpaid', '')::int, (calc.details->>'unpaid')::int, 0);
      c_abs := coalesce(nullif(p->>'absent', '')::int, (calc.details->>'absent')::int, 0);
      c_half := coalesce(nullif(p->>'half', '')::int, (calc.details->>'half')::int, 0);

      net_amt := g_amt + allow_amt + ot_amt + bon_amt - d_amt - adv_amt - stat_amt - adj_amt;
      if net_amt < 0 then
        raise exception 'Net salary cannot be negative. Lower deductions first.';
      end if;

      new_details := calc.details || jsonb_build_object(
        'position', ev_pos,
        'contract', contract_amt,
        'days', c_days,
        'scheduled', c_sched,
        'present', c_pres,
        'offs', c_offs,
        'paid', c_paid,
        'unpaid', c_unpaid,
        'absent', c_abs,
        'half', c_half,
        'gross', g_amt,
        'allowance', allow_amt,
        'ot', ot_amt,
        'bonus', bon_amt,
        'deduction', d_amt,
        'advance', adv_amt,
        'statutory', stat_amt,
        'adjustment', adj_amt,
        'dues', dues_map,
        'manualOverride', true,
        'overrideReason', calc_reason,
        'needsReview', false
      );

      update calculations set details = new_details, net = net_amt
      where period = pid and employee = eid;

      delete from lines where period = pid and employee = eid;
      insert into lines(period, employee, label, amount) values
        (pid, eid, 'Base', g_amt),
        (pid, eid, 'Attendance', -d_amt),
        (pid, eid, 'Overtime', ot_amt),
        (pid, eid, 'Allowance', allow_amt),
        (pid, eid, 'Bonus', bon_amt),
        (pid, eid, 'Statutory', -stat_amt),
        (pid, eid, 'Other', -adj_amt),
        (pid, eid, 'Advances', -adv_amt),
        (pid, eid, 'Rounding', 0);

      after_value := jsonb_build_object('details', new_details, 'net', net_amt, 'reason', calc_reason);
      insert into audit(branch, actor, action, detail)
      values(b, actor, op, jsonb_build_object('before', before_value, 'after', after_value));
      return jsonb_build_object('ok', true, 'net', net_amt);

    elsif op = 'approve' then
      rid := (p->>'id')::uuid;
      select * into per from periods where id = rid and branch = b for update;
      if not found then raise exception 'Unknown cycle'; end if;
      if not (per.stage = 'Draft' and per.last_day < today) then
        raise exception 'Stage locked or incomplete';
      end if;
      if exists(select from periods p2 where p2.branch = b and p2.stage in ('Paid','Approved') and p2.last_day >= per.first_day) then
        raise exception 'Approve cycles in order';
      end if;
      for adv_rec in
        select c.employee, kv.key, kv.value
        from calculations c
        cross join lateral jsonb_each_text(coalesce(c.details->'dues', '{}'::jsonb)) kv
        where c.period = rid
      loop
        if (select outstanding from balances where id = adv_rec.key::uuid) < adv_rec.value::bigint then
          raise exception 'Recalculate advances';
        end if;
        insert into ledger(advance, kind, amount, day, period, reason)
        values(adv_rec.key::uuid, 'Payroll', -adv_rec.value::bigint, per.last_day, rid, 'Approved payroll');
      end loop;
      update periods set stage = 'Superseded' where branch = b and stage = 'Draft' and id <> rid;
      update periods set stage = 'Approved' where id = rid;
      insert into notices(branch, employee, body)
      select b, c.employee,
        'Your payslip for ' || to_char(per.first_day, 'Mon YYYY') || ' is ready! Net pay: Rs ' ||
        to_char(round(c.net::numeric / 100, 2), 'FM99,99,99,990.00') || '. Open Salary to download PDF.'
      from calculations c where c.period = rid;
      before_value := jsonb_build_object('period', rid, 'stage', 'Draft');
      after_value := jsonb_build_object('period', rid, 'stage', 'Approved', 'reason', p->>'reason');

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
