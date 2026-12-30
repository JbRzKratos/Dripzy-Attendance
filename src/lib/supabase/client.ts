import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "../../config/environment.ts";
import {
  clearMfaMarker,
  isMfaCooldownActive,
  MFA_SESSION_STORAGE_KEY,
} from "../auth/session.ts";

let cachedClient: SupabaseClient | null = null;

/**
 * Browser-safe Supabase client using ONLY the public URL and publishable key.
 * All privileged database writes, storage signing, and RBAC stay on the backend.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (cachedClient) return cachedClient;

  const env = getPublicEnv();
  if (!env.isConfigured) return null;

  cachedClient = createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}

export async function getActiveAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function signOutCloud(): Promise<void> {
  clearMfaMarker();
  const client = getSupabaseClient();
  await client?.auth.signOut();
}

export async function hasValidOwnerMfaSession(): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const raw = window.localStorage.getItem(MFA_SESSION_STORAGE_KEY);
    if (!raw || !isMfaCooldownActive(Number(raw))) {
      await signOutCloud();
      return false;
    }
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData.session) {
      await signOutCloud();
      return false;
    }
    const { data: aal, error } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || aal?.currentLevel !== "aal2") {
      await signOutCloud();
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
