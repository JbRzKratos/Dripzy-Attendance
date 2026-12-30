export type AuthAccessStatus = "idle" | "loading" | "ready" | "error";

export interface AuthAccessRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface AuthAccessModuleContract {
  moduleId: "auth-access";
  apiPrefix: "/api/v1/auth";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const AUTH_ACCESS_CONTRACT: AuthAccessModuleContract = {
  moduleId: "auth-access",
  apiPrefix: "/api/v1/auth",
  databaseTables: [
  "workforce.members",
  "workforce.accounts"
],
  integrations: [
  "supabase-auth"
],
};
