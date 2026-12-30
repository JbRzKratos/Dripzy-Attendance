import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateWifiRestrictionPayload } from "./validation.ts";
import type { WifiRestrictionRecord } from "./types.ts";

export const WIFI_RESTRICTION_ENDPOINT = "/api/v1/gateway";

export function createWifiRestrictionApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<WifiRestrictionRecord[]>(WIFI_RESTRICTION_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<WifiRestrictionRecord>(
        `${WIFI_RESTRICTION_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateWifiRestrictionPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<WifiRestrictionRecord>(WIFI_RESTRICTION_ENDPOINT, payload);
    },
  };
}
