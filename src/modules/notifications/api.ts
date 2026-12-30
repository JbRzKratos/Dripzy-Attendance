import { apiClient, type DripzyApiClient } from "../../lib/api/client.ts";
import { validateNotificationsPayload } from "./validation.ts";
import type { NotificationsRecord } from "./types.ts";

export const NOTIFICATIONS_ENDPOINT = "/api/v1/notifications";

export function createNotificationsApi(client: DripzyApiClient = apiClient) {
  return {
    async list() {
      return client.get<NotificationsRecord[]>(NOTIFICATIONS_ENDPOINT);
    },
    async getById(id: string) {
      if (!id.trim()) throw new Error("Record ID is required.");
      return client.get<NotificationsRecord>(
        `${NOTIFICATIONS_ENDPOINT}/${encodeURIComponent(id)}`,
      );
    },
    async create(payload: Record<string, unknown>) {
      const check = validateNotificationsPayload(payload);
      if (!check.valid) throw new Error(check.errors.join(" "));
      return client.post<NotificationsRecord>(NOTIFICATIONS_ENDPOINT, payload);
    },
  };
}
