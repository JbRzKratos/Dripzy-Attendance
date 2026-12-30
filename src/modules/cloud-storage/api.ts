import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateCloudStoragePayload } from "./validation.ts";
import type { CloudStorageRecord } from "./types.ts";

export const CLOUD_STORAGE_ENDPOINT = "/api/v1/storage";

export function createCloudStorageApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<CloudStorageRecord[]>(CLOUD_STORAGE_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<CloudStorageRecord>(
        `${CLOUD_STORAGE_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateCloudStoragePayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<CloudStorageRecord>(CLOUD_STORAGE_ENDPOINT, payload);
    },
  };
}
