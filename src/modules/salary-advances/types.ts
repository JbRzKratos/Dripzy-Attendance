export type SalaryAdvancesStatus = "idle" | "loading" | "ready" | "error";

export interface SalaryAdvancesRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface SalaryAdvancesModuleContract {
  moduleId: "salary-advances";
  apiPrefix: "/api/v1/advances";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const SALARY_ADVANCES_CONTRACT: SalaryAdvancesModuleContract = {
  moduleId: "salary-advances",
  apiPrefix: "/api/v1/advances",
  databaseTables: [
  "workforce.advances",
  "workforce.ledger"
],
  integrations: [
  "payroll-policy"
],
};
