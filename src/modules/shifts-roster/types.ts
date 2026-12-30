export type ShiftsRosterStatus = "idle" | "loading" | "ready" | "error";

export interface ShiftsRosterRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ShiftsRosterModuleContract {
  moduleId: "shifts-roster";
  apiPrefix: "/api/v1/shifts";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const SHIFTS_ROSTER_CONTRACT: ShiftsRosterModuleContract = {
  moduleId: "shifts-roster",
  apiPrefix: "/api/v1/shifts",
  databaseTables: [
  "workforce.shifts",
  "workforce.assignments"
],
  integrations: [
  "attendance-reconciliation"
],
};
