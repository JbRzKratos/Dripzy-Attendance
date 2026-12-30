set search_path=workforce,pg_catalog;
create function validate_policy(p jsonb) returns void language plpgsql as $$
declare k text;
begin
 foreach k in array array['cycle','credit','divisor','proration','off','paid','unpaid','absence','half','overtime','otRate','hours','full','halfMin','weekly','rest','early','overnight','advances','limit','allowance','bonus','rounding','statutory','holidays','leave','review'] loop
 if nullif(trim(p->>k),'') is null then raise exception 'Missing policy field %',k; end if;
 end loop;
 if p->>'review'<>'Confirmed' or p->>'divisor' not in ('Calendar','Scheduled','Fixed') or
 (p->>'divisor'='Fixed' and coalesce((p->>'fixed')::int,0) not between 1 and 31)
 or p->>'proration'<>'Calendar' or p->>'off' not in ('Paid','Unpaid') or p->>'paid'<>'Paid' or p->>'unpaid'<>'Unpaid'
 or p->>'absence'<>'One day' or p->>'half'<>'Half day' or p->>'overtime' not in ('None','Daily') or
 (p->>'otRate')::int not between 0 and 1000 or (p->>'overtime'='Daily' and (p->>'otRate')::int=0)
 or (p->>'cycle')::int not between 1 and 28 or (p->>'credit')::int not between 1 and 31
 or (p->>'limit')::int not between 0 and 100 or (p->>'hours')::int not between 1 and 1440
 or (p->>'full')::int not between 1 and (p->>'hours')::int or (p->>'halfMin')::int not between 1 and (p->>'full')::int
 or (p->>'weekly')::int not between 1 and 168 or (p->>'rest')::int not between 0 and 24
 or p->>'early'<>'Review' or p->>'overnight'<>'Start date' or p->>'advances'<>'Scheduled' or p->>'allowance'<>'Per cycle'
 or p->>'bonus'<>'Manual' or p->>'rounding' not in ('Paise','Rupee') then raise exception 'Unsupported or inconsistent payroll policy'; end if;
end $$;

create function assert_open(b uuid,d date,t date) returns void language plpgsql as $$
begin
 if exists(select from periods where branch=b and stage in ('Approved','Paid') and first_day<=t and last_day>=d) then raise exception 'Payroll locked. Create an authorized revision first.';end if;
 -- Any dependent change invalidates the previous estimate.
 update periods set stage='Superseded' where branch=b and stage='Draft' and first_day<=t and last_day>=d;
end $$;

create function estimate(b uuid,d date,inputs jsonb) returns uuid language plpgsql as $$
declare pol policies; p jsonb; t date; pid uuid; e employees; sal salaries; a record; x jsonb; n int:=0;
 days int; divisor int; rate numeric; gross bigint; deduction bigint; ot bigint; bonus bigint; statutory bigint; adjustments bigint; adv bigint; net bigint; dues jsonb;
begin
 select * into pol from policies where branch=b and effective<=d order by effective desc limit 1;
 p:=pol.settings; perform validate_policy(p);
 t:=(d+interval '1 month')::date-1;
 if extract(day from d)<>(p->>'cycle')::int or exists(select from policies where branch=b and effective between d+1 and t) then raise exception 'Select a complete cycle with a single confirmed policy';end if;
 perform assert_open(b,d,t);
 insert into periods(branch,first_day,last_day,policy) values(b,d,t,pol.id) returning id into pid;
 days:=t-d+1;
 for e in select * from employees where branch=b and joined<=t and coalesce(ended,t)>=d loop
 n:=n+1;
 select * into sal from salaries where employee=e.id and effective<=greatest(d,e.joined) order by effective desc limit 1;
 if sal.employee is null or exists(select from salaries where employee=e.id and effective between greatest(d,e.joined)+1 and least(t,e.ended)) then raise exception 'Missing or split salary for %',e.code;end if;
 select count(*) cnt,count(*) filter(where status='Week off') offs,count(*) filter(where status='Absent') absent,
 count(*) filter(where status='Paid leave') paid,count(*) filter(where status in ('Unpaid leave','Unplanned leave')) unpaid,
 count(*) filter(where status='Half day') half,count(*) filter(where status in ('Manual','Present','Late')) present,
 sum(greatest(0,minutes-(p->>'hours')::int)) filter(where status in ('Manual','Present','Late')) overtime,
 bool_or(status in ('Scheduled','Provisional absence','Missing check out','Pending verification','Early checkout')
 or (status in ('Present','Late','Manual') and (departure is null or minutes<(p->>'full')::int))
 or (status='Half day' and minutes<(p->>'halfMin')::int)) unresolved
 into a from daily where employee=e.id and day between greatest(d,e.joined) and least(t,e.ended);
 if a.cnt<>least(t,e.ended)-greatest(d,e.joined)+1 or a.unresolved or exists(select from requests where employee=e.id and status='Pending' and first_day<=t and last_day>=d and kind<>'Advance') then raise exception 'Complete roster and review attendance and requests for %',e.code;end if;
 x:=inputs->(e.id::text);
 if coalesce(x->>'checked','')<>'yes' or (x->>'statutory') is null or (x->>'bonus') is null or (x->>'adjustment') is null then raise exception 'Review statutory deductions, adjustments and bonuses for %',e.code; end if;
 bonus:=(x->>'bonus')::bigint; statutory:=(x->>'statutory')::bigint; adjustments:=(x->>'adjustment')::bigint;
 if least(bonus,statutory,adjustments)<0 then raise exception 'Invalid payroll inputs';end if;
 divisor:=case p->>'divisor' when 'Calendar' then days when 'Fixed' then (p->>'fixed')::int else a.cnt-a.offs end;
 if divisor<=0 then raise exception 'No scheduled working days';end if;
 rate:=case sal.basis when 'Daily' then sal.base else sal.base::numeric/divisor end;
 gross:=case sal.basis when 'Daily' then sal.base*a.cnt else round(sal.base::numeric*a.cnt/days) end;
 deduction:=round(rate*(a.absent+a.unpaid+a.half*0.5+case when p->>'off'='Paid' then 0 else a.offs end));
 ot:=case when p->>'overtime'='Daily' then round(rate*coalesce(a.overtime,0)*(p->>'otRate')::int/(100*(p->>'hours')::int)) else 0 end;
 select coalesce(sum(least(outstanding,installment)),0),coalesce(jsonb_object_agg(id,least(outstanding,installment)),'{}') into adv,dues from balances
 where employee=e.id and disbursed<=t and due<=t and outstanding>0;
 net:=gross-deduction+ot+sal.allowance+bonus-adv-statutory-adjustments;
 if gross<deduction or net<0 or (adv+statutory+adjustments)*100>(gross-deduction+ot+sal.allowance+bonus)*(p->>'limit')::int then raise exception 'Manual review required for negative pay or deduction cap on %',e.code;end if;
 if p->>'rounding'='Rupee' then net:=round(net::numeric/100)*100; end if;
 insert into calculations values(pid,e.id,to_jsonb(a)||jsonb_build_object('contract',sal.base,'basis',sal.basis,'days',days,'scheduled',a.cnt-a.offs,'gross',gross,'deduction',deduction,'ot',ot,'allowance',sal.allowance,'bonus',bonus,'statutory',statutory,'adjustment',adjustments,'advance',adv,'dues',dues,'inputs',x),net);
 insert into lines values(pid,e.id,'Base',gross),(pid,e.id,'Attendance',-deduction),(pid,e.id,'Overtime',ot),(pid,e.id,'Allowance',sal.allowance),(pid,e.id,'Bonus',bonus),(pid,e.id,'Statutory',-statutory),(pid,e.id,'Other',-adjustments),(pid,e.id,'Advances',-adv),(pid,e.id,'Rounding',net-(gross-deduction+ot+sal.allowance+bonus-adv-statutory-adjustments));
 end loop;
 if n=0 then raise exception 'No employees in this cycle';end if;
 return pid;
end $$;
reset search_path;
