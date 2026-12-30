import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateAuthAccessPayload } from "./validation.ts";
import type { AuthAccessRecord } from "./types.ts";

export const AUTH_ACCESS_ENDPOINT = "/api/v1/auth";

export function createAuthAccessApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<AuthAccessRecord[]>(AUTH_ACCESS_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<AuthAccessRecord>(
        `${AUTH_ACCESS_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateAuthAccessPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<AuthAccessRecord>(AUTH_ACCESS_ENDPOINT, payload);
    },
  };
}
