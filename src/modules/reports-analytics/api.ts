import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateReportsAnalyticsPayload } from "./validation.ts";
import type { ReportsAnalyticsRecord } from "./types.ts";

export const REPORTS_ANALYTICS_ENDPOINT = "/api/v1/reports";

export function createReportsAnalyticsApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<ReportsAnalyticsRecord[]>(REPORTS_ANALYTICS_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<ReportsAnalyticsRecord>(
        `${REPORTS_ANALYTICS_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateReportsAnalyticsPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<ReportsAnalyticsRecord>(REPORTS_ANALYTICS_ENDPOINT, payload);
    },
  };
}
