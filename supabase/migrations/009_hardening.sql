set search_path = workforce, pg_catalog;

-- 1. Tamper-resistant audit trail: block UPDATE and DELETE on workforce.audit.
create or replace function workforce.prevent_audit_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'Audit records are immutable';
end $$;

drop trigger if exists audit_immutable on workforce.audit;
create trigger audit_immutable
before update or delete on workforce.audit
for each row execute function workforce.prevent_audit_mutation();

-- 2. Index nonce expiry and replace per-request full delete with lightweight batched cleanup.
create index if not exists nonces_expires_idx on workforce.nonces(expires);

create or replace function public.consume_nonce(g uuid, n uuid)
returns boolean language plpgsql security definer set search_path = workforce, pg_catalog as $$
begin
  if random() < 0.02 then
    delete from nonces where ctid in (
      select ctid from nonces where expires < now() limit 500
    );
  end if;
  insert into nonces select id, n, now() + interval '2 minutes'
    from gateways where enabled and id = g
    on conflict do nothing;
  return found;
end $$;

revoke all on function workforce.prevent_audit_mutation() from public;
revoke all on function public.consume_nonce(uuid, uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function workforce.prevent_audit_mutation() from anon, authenticated, service_role;
    revoke all on function public.consume_nonce(uuid, uuid) from anon, authenticated;
    grant execute on function public.consume_nonce(uuid, uuid) to service_role;
  end if;
end $$;

reset search_path;
