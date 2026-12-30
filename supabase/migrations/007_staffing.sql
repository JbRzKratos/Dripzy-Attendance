set search_path=workforce,pg_catalog;

-- Unknown staffing figures stay null. A deliberate zero is a separate choice.
alter table branches alter column headcount drop not null;
alter table shifts alter column break_min drop not null, alter column grace drop not null,
  alter column cutoff drop not null, alter column minimum drop not null;
alter table assignments add column saved_rules jsonb;
create function clear_old_shift_rules() returns trigger language plpgsql as $$
begin
 if new.shift is distinct from old.shift then new.saved_rules:=null; end if;
 return new;
end $$;
create trigger changed_assignment before update of shift on assignments
for each row execute function clear_old_shift_rules();

-- Keep historical shift times and rules on the assignments that used them.
create or replace view daily as
with raw as (
 select a.employee,a.day,a.shift,e.branch,e.name,e.code,s.name shift_name,s.grace,s.cutoff,s.break_min,
 (a.day+s.starts) at time zone 'Asia/Kolkata' starts,
 (a.day+(s.ends<s.starts)::int+s.ends) at time zone 'Asia/Kolkata' ends,
 o.kind off_kind,c.status override,c.reason,
 case when c.id is null then i.occurred else c.arrival end arrival,
 case when c.id is null then x.occurred else c.departure end departure,
 i.id in_photo,x.id out_photo,
 exists(select 1 from requests r where r.employee=a.employee and r.first_day=a.day and r.kind in ('Verification','Dispute') and r.status='Pending') pending
 from assignments a join employees e on e.id=a.employee join shifts current_shift on current_shift.id=a.shift
 cross join lateral jsonb_populate_record(current_shift,coalesce(a.saved_rules,'{}'::jsonb)) s
 left join time_off o using(employee,day)
 left join events i on i.employee=a.employee and i.day=a.day and i.kind='In'
 left join events x on x.employee=a.employee and x.day=a.day and x.kind='Out'
 left join lateral(select * from corrections k where k.employee=a.employee and k.day=a.day order by id desc limit 1)c on true
)
select *,case when pending then 'Pending verification' when off_kind is not null then off_kind
 when break_min is null or grace is null or cutoff is null then 'Rules pending'
 when override is not null then override
 when arrival is null then case when now()>ends+make_interval(mins=>cutoff) then 'Provisional absence' else 'Scheduled' end
 when departure is null and now()>ends+make_interval(mins=>cutoff) then 'Missing check out'
 when departure<ends then 'Early checkout'
 when arrival>starts+make_interval(mins=>grace) then 'Late' else 'Present' end status,
 case when break_min is null then null else greatest(0,floor(extract(epoch from departure-arrival)/60)::int-break_min) end minutes
from raw;

-- Retain the existing role checks for all other operations, behind a private entry point.
alter function public.dripzy(uuid,text,jsonb,uuid) set schema workforce;
alter function workforce.dripzy(uuid,text,jsonb,uuid) rename to core_v1;
create function public.dripzy(actor uuid,op text,p jsonb default '{}',via uuid default null)
returns jsonb language plpgsql security definer set search_path=workforce,pg_catalog as $$
declare
 m members; b uuid; org_id uuid; old_shift shifts; updated shifts;
 first_day date; last_day date; today date := (now() at time zone 'Asia/Kolkata')::date;
 response jsonb; before_value jsonb; after_value jsonb;
begin
 if op not in ('setup','branch_settings','shift_settings','estimate','context','punch') then
   return core_v1(actor,op,p,via);
 end if;
 select * into m from members where uid=actor and enabled for update;
 if not found then raise exception 'Access denied'; end if;
 b:=m.branch;
 if op in ('context','punch') then
   if m.role<>'staff' then raise exception 'Access denied'; end if;
   perform 1 from branches where id=b for update;
   response:=core_v1(actor,op,p,via);
   if exists(select from daily where employee=m.employee and day=coalesce((response->>'day')::date,(p->>'day')::date)
             and (break_min is null or grace is null or cutoff is null)) then
     raise exception 'Complete shift rules first';
   end if;
   return response;
 end if;
 if via is not null or not (m.role='owner' or (m.role='manager' and 'settings'=any(m.permissions) and op in ('branch_settings','shift_settings'))) then
   raise exception 'Permission denied';
 end if;

 if op='setup' then
   if b is not null then raise exception 'Already configured'; end if;
   if exists(select from unnest(array['name','branch','address','opens','closes','wifi','shift','starts','ends']) k where nullif(trim(p->>k),'') is null)
   then raise exception 'Complete all business fields'; end if;
   insert into organizations(name,timezone,currency) values(p->>'name','Asia/Kolkata','INR') returning id into org_id;
   insert into branches(org,name,address,headcount,opens,closes,wifi)
   values(org_id,p->>'branch',p->>'address',nullif(p->>'headcount','')::int,(p->>'opens')::time,(p->>'closes')::time,p->>'wifi') returning id into b;
   update members set branch=b where uid=actor;
   insert into gateways(branch) values(b);
   insert into shifts(branch,name,starts,ends,break_min,grace,cutoff,minimum)
   values(b,p->>'shift',(p->>'starts')::time,(p->>'ends')::time,nullif(p->>'break','')::int,nullif(p->>'grace','')::int,
          nullif(p->>'cutoff','')::int,nullif(p->>'minimum','')::int);
   after_value:=p-'address';
 else
   if b is null then raise exception 'Setup required'; end if;
   perform 1 from branches where id=b for update;
   if op='estimate' then
     first_day:=coalesce((p->>'day')::date,today);
     last_day:=(first_day+interval '1 month')::date-1;
     if exists(select from daily where branch=b and day between first_day and last_day and
          (break_min is null or grace is null or cutoff is null)) then raise exception 'Complete shift rules before payroll'; end if;
     return core_v1(actor,op,p,via);
   elsif op='branch_settings' then
     if not (p ?& array['headcount','opens','closes']) then raise exception 'Incomplete branch settings';end if;
     select jsonb_build_object('headcount',headcount,'opens',opens,'closes',closes) into before_value from branches where id=b;
     update branches set headcount=nullif(p->>'headcount','')::int,opens=(p->>'opens')::time,closes=(p->>'closes')::time where id=b
       returning jsonb_build_object('headcount',headcount,'opens',opens,'closes',closes) into after_value;
   else
     select * into old_shift from shifts where branch=b and id=(p->>'shiftId')::uuid for update;
     if not found then raise exception 'Unknown shift';end if;
     if not (p ?& array['shift','starts','ends','break','grace','cutoff','minimum']) or nullif(trim(p->>'shift'),'') is null
       then raise exception 'Incomplete shift settings';end if;
     before_value:=to_jsonb(old_shift);
     -- Keep past days and any day with evidence fixed once the initial rules have been supplied.
     if old_shift.break_min is not null and old_shift.grace is not null and old_shift.cutoff is not null then
       update assignments a set saved_rules=before_value where a.shift=old_shift.id and a.saved_rules is null and (
         a.day<today or exists(select from events v where v.employee=a.employee and v.day=a.day)
         or exists(select from corrections c where c.employee=a.employee and c.day=a.day));
     end if;
     update shifts set name=trim(p->>'shift'),starts=(p->>'starts')::time,ends=(p->>'ends')::time,
       break_min=nullif(p->>'break','')::int,grace=nullif(p->>'grace','')::int,cutoff=nullif(p->>'cutoff','')::int,
       minimum=nullif(p->>'minimum','')::int where id=old_shift.id returning * into updated;
     after_value:=to_jsonb(updated);
     update periods set stage='Superseded' where branch=b and stage='Draft' and exists(
       select from assignments a where a.shift=updated.id and a.saved_rules is null and a.day between periods.first_day and periods.last_day);
   end if;
 end if;
 insert into audit(branch,actor,action,detail) values(b,actor,op,jsonb_build_object('before',before_value,'after',after_value));
 return '{}';
end $$;
revoke all on function public.dripzy(uuid,text,jsonb,uuid) from public;
reset search_path;
