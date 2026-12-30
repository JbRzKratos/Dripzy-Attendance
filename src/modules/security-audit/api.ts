import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateSecurityAuditPayload } from "./validation.ts";
import type { SecurityAuditRecord } from "./types.ts";

export const SECURITY_AUDIT_ENDPOINT = "/api/v1/audit";

export function createSecurityAuditApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<SecurityAuditRecord[]>(SECURITY_AUDIT_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<SecurityAuditRecord>(
        `${SECURITY_AUDIT_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateSecurityAuditPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<SecurityAuditRecord>(SECURITY_AUDIT_ENDPOINT, payload);
    },
  };
}
