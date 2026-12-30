import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateWeekOffsPayload } from "./validation.ts";
import type { WeekOffsRecord } from "./types.ts";

export const WEEK_OFFS_ENDPOINT = "/api/v1/week-offs";

export function createWeekOffsApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<WeekOffsRecord[]>(WEEK_OFFS_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<WeekOffsRecord>(
        `${WEEK_OFFS_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateWeekOffsPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<WeekOffsRecord>(WEEK_OFFS_ENDPOINT, payload);
    },
  };
}
