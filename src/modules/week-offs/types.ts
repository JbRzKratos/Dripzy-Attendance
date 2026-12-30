export type WeekOffsStatus = "idle" | "loading" | "ready" | "error";

export interface WeekOffsRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface WeekOffsModuleContract {
  moduleId: "week-offs";
  apiPrefix: "/api/v1/week-offs";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const WEEK_OFFS_CONTRACT: WeekOffsModuleContract = {
  moduleId: "week-offs",
  apiPrefix: "/api/v1/week-offs",
  databaseTables: [
  "workforce.requests",
  "workforce.days"
],
  integrations: [
  "payroll-policy"
],
};
