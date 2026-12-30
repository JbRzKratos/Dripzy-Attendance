export type NotificationsStatus = "idle" | "loading" | "ready" | "error";

export interface NotificationsRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface NotificationsModuleContract {
  moduleId: "notifications";
  apiPrefix: "/api/v1/notifications";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const NOTIFICATIONS_CONTRACT: NotificationsModuleContract = {
  moduleId: "notifications",
  apiPrefix: "/api/v1/notifications",
  databaseTables: [
  "workforce.notices"
],
  integrations: [],
};
