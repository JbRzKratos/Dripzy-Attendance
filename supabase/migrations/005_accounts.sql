set search_path=workforce,pg_catalog;
create table credentials(uid uuid primary key references members, activation text, expires timestamptz, password_hash text);
alter table credentials enable row level security;
create function public.account_action(g uuid,action text,code_input text,token_hash text,new_hash text,admin_id uuid) returns jsonb language plpgsql security definer set search_path=workforce,pg_catalog as $$
declare u uuid;e employees;c credentials; b uuid;
begin
 if action='invite' then
 select branch into b from members where uid=admin_id and role='owner' and enabled;
 else
 select branch into b from gateways where id=g and enabled;
 end if;
 if b is null then raise exception 'Access denied';end if;
 select * into e from employees where code=code_input and status='Active' and branch=b for update;
 if not found then raise exception 'Invalid credentials'; end if;
 select uid into u from members where employee=e.id and role='staff';
 if action='invite' then
 if u is null then
 insert into members(uid,role,branch,employee) values(gen_random_uuid(),'staff',b,e.id) returning uid into u;
 else update members set enabled=true where uid=u;end if;
 insert into credentials(uid,activation,expires) values(u,token_hash,now()+interval '15 minutes') on conflict(uid) do update set activation=excluded.activation,expires=excluded.expires,password_hash=null;
 insert into audit(branch,actor,action,detail) values(b,admin_id,'invite',jsonb_build_object('code',code_input));
 return '{}';
 end if;
 select * into c from credentials where uid=u for update;
 if not found or not exists(select from members where uid=u and enabled) then raise exception 'Invalid credentials';end if;
 if action='activate' and c.expires>now() and token_hash=c.activation and new_hash is not null then
 update credentials set password_hash=new_hash,activation=null,expires=null where uid=u;
 return jsonb_build_object('uid',u);
 elsif action='login' and c.password_hash is not null then
 return jsonb_build_object('uid',u,'hash',c.password_hash);
 end if;
 raise exception 'Invalid credentials';
end $$;
revoke all on function public.account_action(uuid,text,text,text,text,uuid) from public;
reset search_path;
