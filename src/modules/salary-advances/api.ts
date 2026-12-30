import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateSalaryAdvancesPayload } from "./validation.ts";
import type { SalaryAdvancesRecord } from "./types.ts";

export const SALARY_ADVANCES_ENDPOINT = "/api/v1/advances";

export function createSalaryAdvancesApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<SalaryAdvancesRecord[]>(SALARY_ADVANCES_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<SalaryAdvancesRecord>(
        `${SALARY_ADVANCES_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateSalaryAdvancesPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<SalaryAdvancesRecord>(SALARY_ADVANCES_ENDPOINT, payload);
    },
  };
}
