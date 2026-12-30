import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateShiftsRosterPayload } from "./validation.ts";
import type { ShiftsRosterRecord } from "./types.ts";

export const SHIFTS_ROSTER_ENDPOINT = "/api/v1/shifts";

export function createShiftsRosterApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<ShiftsRosterRecord[]>(SHIFTS_ROSTER_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<ShiftsRosterRecord>(
        `${SHIFTS_ROSTER_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateShiftsRosterPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<ShiftsRosterRecord>(SHIFTS_ROSTER_ENDPOINT, payload);
    },
  };
}
