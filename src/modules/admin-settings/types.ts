export type AdminSettingsStatus = "idle" | "loading" | "ready" | "error";

export interface AdminSettingsRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface AdminSettingsModuleContract {
  moduleId: "admin-settings";
  apiPrefix: "/api/v1/settings";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const ADMIN_SETTINGS_CONTRACT: AdminSettingsModuleContract = {
  moduleId: "admin-settings",
  apiPrefix: "/api/v1/settings",
  databaseTables: [
  "workforce.orgs",
  "workforce.branches",
  "workforce.shifts",
  "workforce.policies"
],
  integrations: [
  "payroll-policy",
  "cafe-gateway"
],
};
