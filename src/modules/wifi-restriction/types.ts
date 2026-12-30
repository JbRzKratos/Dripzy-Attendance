export type WifiRestrictionStatus = "idle" | "loading" | "ready" | "error";

export interface WifiRestrictionRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface WifiRestrictionModuleContract {
  moduleId: "wifi-restriction";
  apiPrefix: "/api/v1/gateway";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const WIFI_RESTRICTION_CONTRACT: WifiRestrictionModuleContract = {
  moduleId: "wifi-restriction",
  apiPrefix: "/api/v1/gateway",
  databaseTables: [
  "workforce.gateways",
  "workforce.nonces"
],
  integrations: [
  "cafe-gateway"
],
};
