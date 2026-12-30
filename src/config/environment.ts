export type AppEnvironment = "development" | "staging" | "production";

export interface PublicEnvConfig {
  appEnv: AppEnvironment;
  siteUrl: string;
  supabaseUrl: string;
  supabasePublishableKey: string;
  restApiBaseUrl: string;
  staffGatewayEnabled: boolean;
  isConfigured: boolean;
}

const FORBIDDEN_KEY_PREFIXES = ["sb_secret_", "service_role"];

/**
 * Validates that a browser-exposed key is strictly a public/publishable key.
 */
export function assertPublicKeyOnly(value: string): string {
  const trimmed = value.trim();
  for (const prefix of FORBIDDEN_KEY_PREFIXES) {
    if (trimmed.toLowerCase().includes(prefix)) {
      throw new Error(
        "Privileged secret keys must never be exposed in frontend configuration.",
      );
    }
  }
  return trimmed;
}

function readEnv(key: string): string {
  try {
    const meta = (import.meta as { env?: Record<string, string | undefined> })
      .env;
    return meta?.[key]?.trim() ?? "";
  } catch {
    return "";
  }
}

export function getPublicEnv(): PublicEnvConfig {
  const rawEnv = readEnv("PUBLIC_APP_ENV");
  const appEnv: AppEnvironment =
    rawEnv === "production" || rawEnv === "staging" ? rawEnv : "development";

  const supabaseUrl = readEnv("PUBLIC_SUPABASE_URL").replace(/\/$/, "");
  const supabasePublishableKey = assertPublicKeyOnly(
    readEnv("PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  );
  const restApiBaseUrl = (
    readEnv("PUBLIC_REST_API_BASE_URL") ||
    (supabaseUrl ? `${supabaseUrl}/functions/v1/workforce` : "")
  ).replace(/\/$/, "");
  const siteUrl = readEnv("PUBLIC_SITE_URL").replace(/\/$/, "");
  const staffGatewayEnabled = readEnv("PUBLIC_STAFF_GATEWAY_ENABLED") === "true";

  return {
    appEnv,
    siteUrl,
    supabaseUrl,
    supabasePublishableKey,
    restApiBaseUrl,
    staffGatewayEnabled,
    isConfigured: Boolean(supabaseUrl && supabasePublishableKey),
  };
}
