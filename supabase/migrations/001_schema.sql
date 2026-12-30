create schema workforce;
revoke all on schema workforce from public;
set search_path = workforce, pg_catalog;

create table organizations(id uuid primary key default gen_random_uuid(), name text not null check(trim(name)<>''), timezone text not null check(timezone='Asia/Kolkata'), currency text not null check(currency='INR'));
create table branches(id uuid primary key default gen_random_uuid(), org uuid not null references organizations, name text not null, address text not null, headcount int not null check(headcount>0), opens time not null, closes time not null, wifi text not null, unique(org,name));
create table gateways(id uuid primary key default gen_random_uuid(), branch uuid not null references branches, enabled boolean not null default false);
create table nonces(gateway uuid references gateways, nonce uuid, expires timestamptz not null, primary key(gateway,nonce));
create table shifts(id uuid primary key default gen_random_uuid(), branch uuid not null references branches, name text not null, starts time not null, ends time not null, break_min int not null check(break_min>=0), grace int not null check(grace>=0), cutoff int not null check(cutoff>=0), minimum int not null check(minimum>=0), unique(branch,name),check(starts<>ends),check(break_min < (extract(epoch from (ends-starts))/60+1440)::int%1440));
create table employees(
 id uuid primary key default gen_random_uuid(), code text generated always as ('DZ'||(seq+1000)::text) stored unique,
 seq int generated always as identity, branch uuid not null references branches, name text not null check(trim(name)<>''), phone text not null, email text,
 joined date not null, ended date check(ended>=joined), position text not null, department text, employment text, shift uuid not null references shifts,
 status text not null default 'Active' check(status in ('Active','Inactive','Resigned')),photo text);
create table identity_checks(employee uuid primary key references employees, kind text, verified boolean default false, last_four text check(last_four ~ '^[0-9]{4}$'), emergency text,address text);
create table members(uid uuid primary key, role text not null check(role in ('owner','manager','staff')), branch uuid references branches, employee uuid unique references employees, permissions text[] not null default '{}', enabled boolean not null default true, check ((role='staff')=(employee is not null)),check(branch is not null or role='owner'));
create table salaries(employee uuid references employees, effective date, basis text not null check(basis in ('Monthly','Daily')), base bigint not null check(base>0), allowance bigint not null check(allowance>=0), primary key(employee,effective));
create table policies(id uuid primary key default gen_random_uuid(),branch uuid not null references branches,effective date not null, settings jsonb not null,confirmed_by uuid references members,confirmed_at timestamptz default now(),unique(branch,effective));
create table assignments(employee uuid references employees, day date, shift uuid not null references shifts, primary key(employee,day));
create table requests(id uuid primary key default gen_random_uuid(),employee uuid not null references employees,kind text not null check(kind in ('Week off','Planned leave','Unplanned leave','Advance','Verification','Dispute','Swap')),first_day date not null,last_day date not null,reason text not null check(trim(reason)<>''),amount bigint,preference text, status text not null default 'Pending' check(status in ('Pending','Approved','Rejected')),created timestamptz default now(),check(last_day>=first_day and last_day-first_day<=365),check(kind<>'Advance' or (amount is not null and amount>0)));
create table time_off(employee uuid references employees, day date, request uuid not null references requests,kind text not null check(kind in ('Week off','Paid leave','Unpaid leave')), primary key(employee,day));
create table events(id uuid primary key,employee uuid not null,day date not null,kind text not null check(kind in ('In','Out')),occurred timestamptz not null,challenge text not null, unique(employee,day,kind),foreign key(employee,day) references assignments);
create table photos(event uuid primary key references events, path text unique not null, bytes int not null check(bytes between 1 and 600000),removed timestamptz);
create table corrections(id bigint generated always as identity primary key, employee uuid not null,day date not null, status text not null check(status in ('Present','Absent','Half day','Manual','Unplanned leave','Pending verification')),arrival timestamptz,departure timestamptz,reason text not null check(trim(reason)<>''),actor uuid not null references members,created timestamptz default now(),foreign key(employee,day) references assignments,check(departure is null or (arrival is not null and departure>arrival and departure<=arrival+interval '24 hours')));
create index by_day on assignments(day,employee);
create index correction_day on corrections(employee,day,id desc);
create index requests_by_employee on requests(employee,status);
create table advances(id uuid primary key default gen_random_uuid(),request uuid unique not null references requests,employee uuid not null references employees,principal bigint not null check(principal>0),installment bigint not null check(installment>0 and installment<=principal),due date not null);
create table periods(id uuid primary key default gen_random_uuid(),branch uuid not null references branches,first_day date not null,last_day date not null, policy uuid not null references policies, stage text not null default 'Draft' check(stage in ('Draft','Approved','Paid','Superseded')),created timestamptz default now(),check(last_day>=first_day));
create unique index active_period on periods(branch,first_day) where stage<>'Superseded';
create table calculations(period uuid references periods,employee uuid references employees,details jsonb not null,net bigint not null check(net>=0),primary key(period,employee));
create table lines(period uuid,employee uuid,label text,amount bigint not null,primary key(period,employee,label),foreign key(period,employee) references calculations);
create table ledger(id uuid primary key default gen_random_uuid(),advance uuid not null references advances,kind text not null check(kind in ('Disbursed','Repayment','Payroll','Reversal')),amount bigint not null check(amount<>0),day date not null,period uuid references periods,reason text not null,unique(advance,period,kind));
create unique index disburse_once on ledger(advance) where kind='Disbursed';
create table payments(period uuid,employee uuid,paid_at timestamptz not null default now(),reference text not null check(trim(reference)<>''),actor uuid not null references members,primary key(period,employee),foreign key(period,employee) references calculations);
create table notices(id bigint generated always as identity primary key,branch uuid references branches,employee uuid references employees,body text not null,created timestamptz default now());
create table audit(id bigint generated always as identity primary key,branch uuid references branches,actor uuid not null references members,action text not null,detail jsonb not null,created timestamptz default now());
create index audit_branch on audit(branch,id desc);
create index notice_branch on notices(branch,id desc);
do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='workforce' loop
 execute format('alter table workforce.%I enable row level security',t.tablename);
 end loop;
end $$;

create view daily as
with raw as (
 select a.*,e.branch,e.name,e.code,s.name shift_name,s.grace,s.cutoff,s.break_min,
 (a.day+s.starts) at time zone 'Asia/Kolkata' starts,
 (a.day+(s.ends<s.starts)::int+s.ends) at time zone 'Asia/Kolkata' ends,
 o.kind off_kind,c.status override,c.reason,
 case when c.id is null then i.occurred else c.arrival end arrival,
 case when c.id is null then x.occurred else c.departure end departure,
 i.id in_photo,x.id out_photo,
 exists(select 1 from requests r where r.employee=a.employee and r.first_day=a.day and r.kind in ('Verification','Dispute') and r.status='Pending') pending
 from assignments a join employees e on e.id=a.employee join shifts s on s.id=a.shift
 left join time_off o using(employee,day)
 left join events i on i.employee=a.employee and i.day=a.day and i.kind='In'
 left join events x on x.employee=a.employee and x.day=a.day and x.kind='Out'
 left join lateral(select * from corrections k where k.employee=a.employee and k.day=a.day order by id desc limit 1)c on true
)
select *,case when pending then 'Pending verification' when off_kind is not null then off_kind when override is not null then override
 when arrival is null then case when now()>ends+make_interval(mins=>cutoff) then 'Provisional absence' else 'Scheduled' end
 when departure is null and now()>ends+make_interval(mins=>cutoff) then 'Missing check out'
 when departure<ends then 'Early checkout'
 when arrival>starts+make_interval(mins=>grace) then 'Late' else 'Present' end status,
 greatest(0,floor(extract(epoch from departure-arrival)/60)::int-break_min) minutes
from raw;
create view balances as select a.*,coalesce(sum(l.amount),0)::bigint outstanding, min(l.day) filter(where l.kind='Disbursed') disbursed from advances a left join ledger l on l.advance=a.id group by a.id;
reset search_path;
