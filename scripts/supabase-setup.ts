import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function setupSQL() {
  const parts = readdirSync("supabase/migrations")
    .filter((s) => s.endsWith(".sql"))
    .sort()
    .map(
      (s) =>
        "-- " + s + "\n" + readFileSync("supabase/migrations/" + s, "utf8"),
    );
  return [
    `-- DRIPZY • one-time installation on an EMPTY Supabase testing project.
-- First disable signups and create only your own confirmed owner login.
-- Run the entire file as one SQL Editor query. Never run this after CLI migrations.
begin;
do $guard$
begin
 if to_regnamespace('workforce') is not null then raise exception 'Workforce already exists. Installation stopped.'; end if;
 if (select count(*) from auth.users)<>1 or not exists(select from auth.users where email is not null and email_confirmed_at is not null and deleted_at is null and is_anonymous is false) then
   raise exception 'First create exactly one confirmed owner under Authentication > Users.';
 end if;
 if exists(select from storage.buckets where id in ('attendance','documents')) then raise exception 'Existing buckets found. Use an empty staging project.';end if;
end $guard$;`,
    ...parts,
    `insert into workforce.members(uid,role) select id,'owner' from auth.users where email_confirmed_at is not null;
do $verify$
begin
 if (select count(*) from workforce.members where role='owner')<>1 then raise exception 'Owner setup failed';end if;
 if (select count(*) from storage.buckets where id in ('attendance','documents') and not public)<>2 then raise exception 'Storage setup failed';end if;
end $verify$;
commit;
select 'Dripzy ready' as result, 1 as owners, 2 as private_buckets;`,
  ].join("\n\n");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  mkdirSync("deliverables", { recursive: true });
  writeFileSync("deliverables/Dripzy-Supabase-Setup.sql", setupSQL());
}
