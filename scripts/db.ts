import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
export const owner = "00000000-0000-4000-8000-000000000001";
export async function database(path?: string) {
  const db = new PGlite(path);
  await db.exec(
    "create table if not exists local_migrations(name text primary key)",
  );
  for (const f of readdirSync("supabase/migrations")
    .sort()
    .filter((n) => n.endsWith(".sql") && !n.includes("cloud"))) {
    if (
      (await db.query("select 1 from local_migrations where name=$1", [f])).rows
        .length
    )
      continue;
    await db.transaction(async (tx) => {
      await tx.exec(readFileSync("supabase/migrations/" + f, "utf8"));
      await tx.query("insert into local_migrations values($1)", [f]);
    });
  }
  await db.query(
    "insert into workforce.members(uid,role) values($1,'owner') on conflict do nothing",
    [owner],
  );
  return {
    db,
    async call(
      op: string,
      p: object = {},
      uid = owner,
      gateway: string | null = null,
    ) {
      return (
        await db.query<{ value: any }>(
          "select public.dripzy($1,$2,$3::jsonb,$4) as value",
          [uid, op, JSON.stringify(p), gateway],
        )
      ).rows[0].value;
    },
  };
}
