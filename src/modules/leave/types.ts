export type LeaveStatus = "idle" | "loading" | "ready" | "error";

export interface LeaveRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface LeaveModuleContract {
  moduleId: "leave";
  apiPrefix: "/api/v1/leave";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const LEAVE_CONTRACT: LeaveModuleContract = {
  moduleId: "leave",
  apiPrefix: "/api/v1/leave",
  databaseTables: [
  "workforce.requests",
  "workforce.days"
],
  integrations: [
  "payroll-policy",
  "storage-private"
],
};
