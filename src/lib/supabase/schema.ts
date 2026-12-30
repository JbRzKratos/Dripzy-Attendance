/**
 * Reference contract for the private PostgreSQL `workforce` schema.
 * Actual schema definitions live under `supabase/migrations/`.
 * Direct browser access to these tables is intentionally revoked; access occurs
 * strictly via authenticated backend APIs / Edge Functions.
 */
export const WORKFORCE_SCHEMA = "workforce" as const;

export const DATABASE_MIGRATIONS = [
  "001_schema.sql",
  "002_payroll.sql",
  "003_api.sql",
  "004_cloud.sql",
  "005_accounts.sql",
  "006_cloud.sql",
  "007_staffing.sql",
  "008_cloud.sql",
] as const;

export const PRIVATE_TABLES = [
  "workforce.orgs",
  "workforce.branches",
  "workforce.members",
  "workforce.employees",
  "workforce.accounts",
  "workforce.salaries",
  "workforce.shifts",
  "workforce.assignments",
  "workforce.gateways",
  "workforce.nonces",
  "workforce.events",
  "workforce.days",
  "workforce.corrections",
  "workforce.requests",
  "workforce.advances",
  "workforce.ledger",
  "workforce.policies",
  "workforce.periods",
  "workforce.payroll_rows",
  "workforce.notices",
  "workforce.audit",
] as const;
