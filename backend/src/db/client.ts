import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

export type DbDriver = "pglite" | "postgres";

export interface DatabaseContext {
  driver: DbDriver;
  db: ReturnType<typeof drizzlePglite<typeof schema>>;
  ensureLocalSchema: () => Promise<void>;
  close: () => Promise<void>;
}

const LOCAL_BOOTSTRAP_SQL = `
CREATE SCHEMA IF NOT EXISTS workforce;
CREATE TABLE IF NOT EXISTS workforce.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  currency text NOT NULL DEFAULT 'INR',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS workforce.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org uuid NOT NULL REFERENCES workforce.organizations(id),
  name text NOT NULL,
  address text NOT NULL,
  wifi text NOT NULL,
  opens time NOT NULL,
  closes time NOT NULL,
  headcount int
);
CREATE TABLE IF NOT EXISTS workforce.shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch uuid NOT NULL REFERENCES workforce.branches(id),
  name text NOT NULL,
  starts time NOT NULL,
  ends time NOT NULL,
  break_min int,
  grace int,
  cutoff int,
  minimum int
);
CREATE TABLE IF NOT EXISTS workforce.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch uuid NOT NULL REFERENCES workforce.branches(id),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  phone text NOT NULL,
  status text NOT NULL DEFAULT 'Active',
  joined text NOT NULL
);
CREATE TABLE IF NOT EXISTS workforce.audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch uuid REFERENCES workforce.branches(id),
  actor uuid,
  action text NOT NULL,
  created timestamptz NOT NULL DEFAULT now()
);
`;

export function createDatabase(
  options: { databaseUrl?: string; pgliteDir?: string } = {},
): DatabaseContext {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;

  if (databaseUrl) {
    const client = postgres(databaseUrl, { max: 5, prepare: false });
    const db = drizzlePostgres(client, { schema }) as unknown as ReturnType<
      typeof drizzlePglite<typeof schema>
    >;
    return {
      driver: "postgres",
      db,
      ensureLocalSchema: async () => {},
      close: () => client.end(),
    };
  }

  const pglite = new PGlite(options.pgliteDir);
  const db = drizzlePglite(pglite, { schema });
  return {
    driver: "pglite",
    db,
    ensureLocalSchema: async () => {
      await pglite.exec(LOCAL_BOOTSTRAP_SQL);
    },
    close: () => pglite.close(),
  };
}
