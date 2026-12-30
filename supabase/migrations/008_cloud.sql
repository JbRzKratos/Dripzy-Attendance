-- Supabase installations can have explicit default grants in addition to PUBLIC.
revoke all on function workforce.core_v1(uuid,text,jsonb,uuid) from anon, authenticated, service_role;
revoke all on function public.dripzy(uuid,text,jsonb,uuid) from anon, authenticated;
revoke all on function public.consume_nonce(uuid,uuid) from anon, authenticated;
revoke all on function public.account_action(uuid,text,text,text,text,uuid) from anon, authenticated;
grant execute on function public.dripzy(uuid,text,jsonb,uuid) to service_role;
