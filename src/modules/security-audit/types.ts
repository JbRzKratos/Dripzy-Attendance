export type SecurityAuditStatus = "idle" | "loading" | "ready" | "error";

export interface SecurityAuditRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface SecurityAuditModuleContract {
  moduleId: "security-audit";
  apiPrefix: "/api/v1/audit";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const SECURITY_AUDIT_CONTRACT: SecurityAuditModuleContract = {
  moduleId: "security-audit",
  apiPrefix: "/api/v1/audit",
  databaseTables: [
  "workforce.audit",
  "workforce.nonces"
],
  integrations: [
  "supabase-auth",
  "cafe-gateway"
],
};
