export type AttendanceStatus = "idle" | "loading" | "ready" | "error";

export interface AttendanceRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface AttendanceModuleContract {
  moduleId: "attendance";
  apiPrefix: "/api/v1/attendance";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const ATTENDANCE_CONTRACT: AttendanceModuleContract = {
  moduleId: "attendance",
  apiPrefix: "/api/v1/attendance",
  databaseTables: [
  "workforce.events",
  "workforce.days",
  "workforce.corrections"
],
  integrations: [
  "attendance-reconciliation",
  "photo-watermark",
  "storage-private"
],
};
