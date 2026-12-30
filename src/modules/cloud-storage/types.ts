export type CloudStorageStatus = "idle" | "loading" | "ready" | "error";

export interface CloudStorageRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface CloudStorageModuleContract {
  moduleId: "cloud-storage";
  apiPrefix: "/api/v1/storage";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const CLOUD_STORAGE_CONTRACT: CloudStorageModuleContract = {
  moduleId: "cloud-storage",
  apiPrefix: "/api/v1/storage",
  databaseTables: [
  "workforce.events",
  "storage.buckets"
],
  integrations: [
  "storage-private",
  "cloudflare-r2",
  "photo-watermark"
],
};
