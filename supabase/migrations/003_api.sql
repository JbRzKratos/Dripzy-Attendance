set search_path=workforce,pg_catalog;
create function public.dripzy(actor uuid,op text,p jsonb default '{}',via uuid default null)
returns jsonb language plpgsql security definer set search_path=workforce,pg_catalog as $$
declare m members;b uuid;emp uuid;eid uuid;sid uuid;rid uuid;d date;t date;today date:=(now() at time zone 'Asia/Kolkata')::date; r requests; row_day daily; pay periods; s jsonb; a balances; result jsonb:='{}'; owner boolean; money boolean;staff boolean; msg text;reason text:=nullif(trim(p->>'reason'),'');rec record;
begin
 select * into m from members where uid=actor and enabled;
 if not found then raise exception 'Access denied';end if;
 owner:=m.role='owner';staff:=m.role='staff';money:=owner or 'payroll'=any(m.permissions) or staff;
 b:=m.branch;emp:=m.employee;
 if staff then
 if via is null or not exists(select from gateways where id=via and branch=b and enabled) or not exists(select from employees where id=emp and branch=b and status='Active' and joined<=today and coalesce(ended,today)>=today) then raise exception 'Staff network or account unavailable';end if;
 if op not in ('snapshot','request','punch','context') then raise exception 'Access denied';end if;
 elsif via is not null then raise exception 'Staff only';
 elsif not owner and op<>'snapshot' and not (op=any(m.permissions) and op in ('assign','correct','shift','decide','photo','request')) then raise exception 'Permission denied'; end if;
 if op='setup' and owner and b is null then
 perform 1 from members where uid=actor and branch is null for update;
 if not found then raise exception 'Already configured';end if;
 if not (p ?& array['name','branch','address','headcount','opens','closes','wifi','shift','starts','ends','break','grace','cutoff','minimum']) or exists(select from jsonb_each_text(p) where nullif(trim(value),'') is null) then raise exception 'Complete all business fields';end if;
 insert into organizations(name,timezone,currency) values(p->>'name','Asia/Kolkata','INR') returning id into rid;
 insert into branches(org,name,address,headcount,opens,closes,wifi) values(rid,p->>'branch',p->>'address',(p->>'headcount')::int,(p->>'opens')::time,(p->>'closes')::time,p->>'wifi') returning id into b;
 update members set branch=b where uid=actor;
 insert into gateways(branch) values(b);
 elsif b is null then
 if op='snapshot' and owner then return jsonb_build_object('setup',true);end if;
 raise exception 'Setup required';
 end if;
 if op<>'snapshot' then perform 1 from branches where id=b for update;end if;
 d:=coalesce((p->>'day')::date,today);t:=coalesce((p->>'until')::date,d);
 if t<d or t-d>365 then raise exception 'Choose up to 366 days';end if;
 eid:=coalesce(emp,(p->>'employee')::uuid);sid:=(p->>'shiftId')::uuid;rid:=(p->>'id')::uuid;
 if eid is not null and not exists(select from employees where id=eid and branch=b) then raise exception 'Unknown employee';end if;
 if sid is not null and not exists(select from shifts where id=sid and branch=b) then raise exception 'Unknown shift';end if;
 if op='snapshot' then
 return jsonb_build_object(
 'role',m.role,'permissions',m.permissions,'today',today,'now',now(),'branch',(select to_jsonb(z) from branches z where id=b),
 'gateway',case when owner then (select to_jsonb(z) from gateways z where branch=b limit 1) end,
 'managers',coalesce((select jsonb_agg(z) from members z where branch=b and role='manager' and owner),'[]'),
 'shifts',coalesce((select jsonb_agg(z order by starts) from shifts z where branch=b),'[]'),
 'employees',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('salary',case when money then (select to_jsonb(z) from salaries z where z.employee=e.id order by effective desc limit 1) end,'identity',case when owner then (select to_jsonb(z) from identity_checks z where employee=e.id) end,'activated',exists(select from members where employee=e.id and enabled)) order by e.name) from employees e where branch=b and (emp is null or id=emp)),'[]'),
 'days',coalesce((select jsonb_agg(z order by day,name) from daily z where branch=b and day between d and t and (eid is null or employee=eid)),'[]'),
 'requests',coalesce((select jsonb_agg(z order by created desc) from requests z where employee in (select id from employees where branch=b and (emp is null or id=emp)) and (money or kind<>'Advance')),'[]'),
 'advances',coalesce((select jsonb_agg(z) from balances z where money and employee in (select id from employees where branch=b and (emp is null or id=emp))),'[]'),
 'ledger',coalesce((select jsonb_agg(z order by day desc) from ledger z join balances bal on z.advance=bal.id where money and bal.employee in (select id from employees where branch=b and (emp is null or id=emp))),'[]'),
 'policies',coalesce((select jsonb_agg(z order by effective desc) from policies z where branch=b and money and not staff),'[]'),
 'payroll',coalesce((select jsonb_agg(to_jsonb(z)||jsonb_build_object('start',y.first_day,'end',y.last_day,'stage',y.stage) order by y.first_day desc) from calculations z join periods y on z.period=y.id where y.branch=b and money and y.stage<>'Superseded' and (emp is null or z.employee=emp)),'[]'),
 'notices',coalesce((select jsonb_agg(z order by id desc) from (select * from notices where branch=b and (employee=emp or (emp is null and employee is null)) order by id desc limit 100)z),'[]'),
 'audit',coalesce((select jsonb_agg(z) from (select * from audit where branch=b and owner order by id desc limit 300)z),'[]'),
 'bytes',(select coalesce(sum(bytes),0) from photos f join events v on f.event=v.id join employees e on v.employee=e.id where e.branch=b and f.removed is null and owner)
 );
 elsif op in ('setup','shift') then
 if op='setup' and exists(select from shifts where branch=b) then raise exception 'Already configured';end if;
 insert into shifts(branch,name,starts,ends,break_min,grace,cutoff,minimum) values(b,p->>'shift',(p->>'starts')::time,(p->>'ends')::time,(p->>'break')::int,(p->>'grace')::int,(p->>'cutoff')::int,(p->>'minimum')::int);
 elsif op='employee' then
 if eid is null then
 perform assert_open(b,d,'infinity');
 insert into employees(branch,name,phone,email,joined,position,department,employment,shift)
 values(b,p->>'name',p->>'phone',p->>'email',d,p->>'position',p->>'department',p->>'employment',sid) returning id into eid;
 insert into assignments select eid,g::date,sid from generate_series(greatest(d,today-31),greatest(d,today)+30,interval '1 day')g;
 else
 update employees set name=p->>'name',phone=p->>'phone',email=p->>'email',position=p->>'position',department=p->>'department',employment=p->>'employment',shift=sid where id=eid;
 end if;
 insert into identity_checks values(eid,p->>'kind',coalesce((p->>'verified')::boolean,false),nullif(p->>'last_four',''),p->>'emergency',p->>'address') on conflict(employee) do update set kind=excluded.kind,verified=excluded.verified,last_four=excluded.last_four,emergency=excluded.emergency,address=excluded.address;
 result:=jsonb_build_object('employee',eid);
 elsif op='status' then
 perform assert_open(b,d,'infinity');
 update employees set status=p->>'status',ended=case when p->>'status'<>'Active' then d end where id=eid;
 if p->>'status'<>'Active' then update members set enabled=false where employee=eid; end if;
 elsif op='salary' then
 perform assert_open(b,d,'infinity');
 insert into salaries values(eid,d,p->>'basis',(p->>'base')::bigint,(p->>'allowance')::bigint);
 elsif op='policy' then
 perform validate_policy(p->'settings');perform assert_open(b,d,'infinity');
 insert into policies(branch,effective,settings,confirmed_by) values(b,d,p->'settings',actor);
 elsif op='assign' then
 perform assert_open(b,d,t);
 if exists(select from events where employee=eid and day between d and t) or exists(select from corrections where employee=eid and day between d and t) then raise exception 'Recorded attendance already exists';end if;
 insert into assignments select eid,g::date,sid from generate_series(d,t,interval '1 day')g join employees e on e.id=eid and g::date between e.joined and coalesce(e.ended,t)
 on conflict(employee,day) do update set shift=excluded.shift;
 if not found then raise exception 'Outside employment dates';end if;
 msg:='Shift assigned from '||d||' to '||t;
 elsif op='correct' then
 perform assert_open(b,d,d);
 if d>today or (p->>'arrival')::timestamptz>now() or (p->>'departure')::timestamptz>now() or exists(select from time_off where employee=eid and day=d) then raise exception 'Invalid date or approved time off';end if;
 insert into corrections(employee,day,status,arrival,departure,reason,actor) values(eid,d,p->>'status',(p->>'arrival')::timestamptz,(p->>'departure')::timestamptz,reason,actor);
 msg:='Attendance updated for '||d;
 elsif op='request' then
 if p->>'kind'='Advance' and not money then raise exception 'Permission denied';end if;
 if p->>'kind'<>'Advance' then perform assert_open(b,d,t);end if;
 insert into requests(employee,kind,first_day,last_day,reason,amount,preference) values(eid,p->>'kind',d,t,reason,(p->>'amount')::bigint,p->>'preference') returning id into rid;
 result:=jsonb_build_object('id',rid);
 if p->>'kind'<>'Advance' then insert into notices(branch,body) values(b,(p->>'kind')||' requested for '||d);end if;
 elsif op='decide' then
 select * into r from requests where id=rid and status='Pending' and employee in(select id from employees where branch=b);
 if not found or (r.kind='Advance' and not owner) then raise exception 'Request unavailable';end if;
 eid:=r.employee;d:=coalesce((p->>'day')::date,r.first_day);t:=coalesce((p->>'until')::date,r.last_day);
 if t<d or t-d>365 then raise exception 'Invalid range';end if;
 if r.kind<>'Advance' then perform assert_open(b,d,t);end if;
 if p->>'status'='Approved' then
 if r.kind in ('Verification','Dispute') and not exists(select from corrections where employee=eid and day=r.first_day and created>=r.created) then raise exception 'Review and correct attendance before approving';end if;
 if r.kind='Advance' then
 insert into advances(request,employee,principal,installment,due) values(rid,eid,(p->>'amount')::bigint,(p->>'installment')::bigint,d);
 elsif r.kind in ('Week off','Planned leave','Unplanned leave') then
 if exists(select from daily where employee=eid and day between d and t and arrival is not null) then raise exception 'Resolve existing attendance first';end if;
 insert into time_off select eid,g::date,rid,case when r.kind='Week off' then 'Week off' else p->>'treatment' end from generate_series(d,t,interval '1 day')g;
 elsif r.kind='Swap' then
 if exists(select from events where employee=eid and day=d) then raise exception 'Already recorded';end if;
 update assignments set shift=sid where employee=eid and day=d;
 if not found then raise exception 'No assigned day';end if;
 end if;
 end if;
 if p->>'status' not in ('Approved','Rejected') then raise exception 'Invalid decision';end if;
 update requests set status=p->>'status',first_day=d,last_day=t where id=rid;
 msg:=r.kind||' · '||(p->>'status');
 elsif op='ledger' then
 select * into a from balances where id=rid and employee in(select id from employees where branch=b);
 if not found or d>today or (p->>'kind'='Repayment' and (a.disbursed is null or d<a.disbursed or (p->>'amount')::bigint not between 1 and a.outstanding)) or p->>'kind' not in ('Repayment','Disbursed') then raise exception 'Invalid transaction';end if;
 perform assert_open(b,d,'infinity');
 insert into ledger(advance,kind,amount,day,reason) values(rid,p->>'kind',case when p->>'kind'='Disbursed' then a.principal else -(p->>'amount')::bigint end,d,reason);
 eid:=a.employee;msg:='Advance · '||(p->>'kind');

 elsif op='estimate' then
 result:=jsonb_build_object('period',estimate(b,d,p->'inputs'));
 elsif op in ('approve','paid','revise') then
 select * into pay from periods where id=rid and branch=b;
 if not found then raise exception 'Unknown cycle';end if;
 if op='approve' and pay.stage='Draft' and pay.last_day<today then
 if exists(select from periods where branch=b and stage in ('Paid','Approved') and last_day>=pay.first_day) then raise exception 'Approve cycles in order';end if;
 for rec in select c.employee,kv.* from calculations c cross join lateral jsonb_each_text(c.details->'dues')kv where period=rid loop
 if (select outstanding from balances where id=rec.key::uuid)<rec.value::bigint then raise exception 'Recalculate advances';end if;
 insert into ledger(advance,kind,amount,day,period,reason) values(rec.key::uuid,'Payroll',-rec.value::bigint,pay.last_day,rid,'Approved payroll');
 end loop;
 update periods set stage='Superseded' where branch=b and stage='Draft' and id<>rid;
 update periods set stage='Approved' where id=rid;
 elsif op='paid' and pay.stage='Approved' then
 insert into payments select rid,employee,now(),reason,actor from calculations where period=rid;
 update periods set stage='Paid' where id=rid;
 elsif op='revise' and pay.stage='Approved' and reason is not null and not exists(select from periods where branch=b and first_day>pay.last_day and stage in ('Approved','Paid')) then
 insert into ledger(advance,kind,amount,day,period,reason) select advance,'Reversal',-amount,day,rid,p->>'reason' from ledger where period=rid and kind='Payroll';
 update periods set stage='Superseded' where branch=b and (id=rid or stage='Draft');
 else raise exception 'Stage locked or incomplete';end if;
 insert into notices(branch,employee,body) select b,employee,'Payroll '||pay.first_day||' · '||op from calculations where period=rid;
 elsif op='photo' then
 return (select jsonb_build_object('path',f.path) from photos f join events v on v.id=f.event join employees e on e.id=v.employee where f.event=rid and e.branch=b and f.removed is null);
 elsif op='manager' then
 update members set permissions=array(select jsonb_array_elements_text(p->'permissions')),enabled=(p->>'enabled')::boolean where uid=(p->>'uid')::uuid and role='manager' and branch=b;
 if not found then raise exception 'Manager not found';end if;
 elsif op='gateway' then
 update gateways set enabled=(p->>'enabled')::boolean where branch=b;
 elsif op='link' then
 if p->>'role'='staff' and eid is not null then
 insert into members(uid,role,branch,employee) values((p->>'uid')::uuid,'staff',b,eid);
 elsif p->>'role'='manager' then
 insert into members(uid,role,branch,permissions) values((p->>'uid')::uuid,'manager',b,array(select jsonb_array_elements_text(p->'permissions')));
 else raise exception 'Invalid role';end if;
 elsif op in ('context','punch') and staff then
 select * into row_day from daily where employee=emp and day in (today,today-1) and now() between starts-interval '2 hours' and ends+make_interval(mins=>cutoff) and off_kind is null and override is null and departure is null order by day limit 1;
 if not found then raise exception 'No open scheduled shift';end if;
 if op='context' then return jsonb_build_object('code',row_day.code,'name',row_day.name,'day',row_day.day,'branch',(select name from branches where id=b),'kind',case when row_day.arrival is null then 'In' else 'Out' end,'time',now());end if;
 if (p->>'kind'='In')<>(row_day.arrival is null) or d<>row_day.day or abs(extract(epoch from now()-(p->>'time')::timestamptz))>60 then raise exception 'Shift changed or duplicate event';end if;
 perform assert_open(b,d,d);
 insert into events values(rid,emp,d,p->>'kind',(p->>'time')::timestamptz,p->>'challenge');
 insert into photos(event,path,bytes) values(rid,p->>'path',(p->>'bytes')::int);
 msg:='Checked '||lower(p->>'kind')||' · '||d;
 else raise exception 'Unknown action';end if;
 if msg is not null then insert into notices(branch,employee,body) values(b,eid,msg);end if;
 insert into audit(branch,actor,action,detail) values(b,actor,op,(p-'phone'-'address'-'email'-'emergency'-'last_four'-'inputs')||result);
 return result;
end $$;
revoke all on function public.dripzy(uuid,text,jsonb,uuid) from public;
create function public.consume_nonce(g uuid,n uuid) returns boolean language plpgsql security definer set search_path=workforce,pg_catalog as $$
begin
 delete from nonces where expires<now();
 insert into nonces select id,n,now()+interval '2 minutes' from gateways where enabled and id=g on conflict do nothing;
 return found;
end $$;
revoke all on function public.consume_nonce(uuid,uuid) from public;
reset search_path;



