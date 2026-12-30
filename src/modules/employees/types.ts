export type EmployeesStatus = "idle" | "loading" | "ready" | "error";

export interface EmployeesRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface EmployeesModuleContract {
  moduleId: "employees";
  apiPrefix: "/api/v1/employees";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const EMPLOYEES_CONTRACT: EmployeesModuleContract = {
  moduleId: "employees",
  apiPrefix: "/api/v1/employees",
  databaseTables: [
  "workforce.employees",
  "workforce.salaries"
],
  integrations: [
  "storage-private",
  "supabase-auth"
],
};
