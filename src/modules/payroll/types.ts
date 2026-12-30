export type PayrollStatus = "idle" | "loading" | "ready" | "error";

export interface PayrollRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface PayrollModuleContract {
  moduleId: "payroll";
  apiPrefix: "/api/v1/payroll";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const PAYROLL_CONTRACT: PayrollModuleContract = {
  moduleId: "payroll",
  apiPrefix: "/api/v1/payroll",
  databaseTables: [
  "workforce.policies",
  "workforce.periods",
  "workforce.payroll_rows"
],
  integrations: [
  "payroll-policy",
  "reports-export"
],
};
