import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validatePayrollPayload } from "./validation.ts";
import type { PayrollRecord } from "./types.ts";

export const PAYROLL_ENDPOINT = "/api/v1/payroll";

export function createPayrollApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<PayrollRecord[]>(PAYROLL_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<PayrollRecord>(
        `${PAYROLL_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validatePayrollPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<PayrollRecord>(PAYROLL_ENDPOINT, payload);
    },
  };
}
