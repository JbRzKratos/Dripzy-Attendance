import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateFaceLivenessPayload } from "./validation.ts";
import type { FaceLivenessRecord } from "./types.ts";

export const FACE_LIVENESS_ENDPOINT = "/api/v1/verification";

export function createFaceLivenessApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<FaceLivenessRecord[]>(FACE_LIVENESS_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<FaceLivenessRecord>(
        `${FACE_LIVENESS_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateFaceLivenessPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<FaceLivenessRecord>(FACE_LIVENESS_ENDPOINT, payload);
    },
  };
}
