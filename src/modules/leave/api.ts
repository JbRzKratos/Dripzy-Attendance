import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateLeavePayload } from "./validation.ts";
import type { LeaveRecord } from "./types.ts";

export const LEAVE_ENDPOINT = "/api/v1/leave";

export function createLeaveApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<LeaveRecord[]>(LEAVE_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<LeaveRecord>(
        `${LEAVE_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateLeavePayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<LeaveRecord>(LEAVE_ENDPOINT, payload);
    },
  };
}
