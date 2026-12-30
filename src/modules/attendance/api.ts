import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateAttendancePayload } from "./validation.ts";
import type { AttendanceRecord } from "./types.ts";

export const ATTENDANCE_ENDPOINT = "/api/v1/attendance";

export function createAttendanceApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<AttendanceRecord[]>(ATTENDANCE_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<AttendanceRecord>(
        `${ATTENDANCE_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateAttendancePayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<AttendanceRecord>(ATTENDANCE_ENDPOINT, payload);
    },
  };
}
