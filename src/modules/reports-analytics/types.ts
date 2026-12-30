export type ReportsAnalyticsStatus = "idle" | "loading" | "ready" | "error";

export interface ReportsAnalyticsRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ReportsAnalyticsModuleContract {
  moduleId: "reports-analytics";
  apiPrefix: "/api/v1/reports";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const REPORTS_ANALYTICS_CONTRACT: ReportsAnalyticsModuleContract = {
  moduleId: "reports-analytics",
  apiPrefix: "/api/v1/reports",
  databaseTables: [
  "workforce.days",
  "workforce.ledger",
  "workforce.payroll_rows"
],
  integrations: [
  "reports-export"
],
};
