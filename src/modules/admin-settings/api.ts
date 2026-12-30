import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateAdminSettingsPayload } from "./validation.ts";
import type { AdminSettingsRecord } from "./types.ts";

export const ADMIN_SETTINGS_ENDPOINT = "/api/v1/settings";

export function createAdminSettingsApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<AdminSettingsRecord[]>(ADMIN_SETTINGS_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<AdminSettingsRecord>(
        `${ADMIN_SETTINGS_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateAdminSettingsPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<AdminSettingsRecord>(ADMIN_SETTINGS_ENDPOINT, payload);
    },
  };
}
