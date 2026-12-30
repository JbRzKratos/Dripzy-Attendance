grant execute on function public.dripzy(uuid,text,jsonb,uuid) to service_role;
grant execute on function public.consume_nonce(uuid,uuid) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('attendance','attendance',false,600000,array['image/jpeg']),
('documents','documents',false,5000000,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false;
