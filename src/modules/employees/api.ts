import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateEmployeesPayload } from "./validation.ts";
import type { EmployeesRecord } from "./types.ts";

export const EMPLOYEES_ENDPOINT = "/api/v1/employees";

export function createEmployeesApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<EmployeesRecord[]>(EMPLOYEES_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<EmployeesRecord>(
        `${EMPLOYEES_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateEmployeesPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<EmployeesRecord>(EMPLOYEES_ENDPOINT, payload);
    },
  };
}
