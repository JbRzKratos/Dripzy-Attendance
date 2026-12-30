import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
export const local = !url && location.hostname === "127.0.0.1";
const MFA_TS_KEY = "dripzy_mfa_verified_at";
export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const cloud = url
  ? createClient(
      url,
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
        import.meta.env.VITE_SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      },
    )
  : null;
export function markMfaVerified() {
  try {
    localStorage.setItem(MFA_TS_KEY, String(Date.now()));
  } catch {}
}
export async function clearMfaSession() {
  try {
    localStorage.removeItem(MFA_TS_KEY);
  } catch {}
  await cloud?.auth.signOut();
}
export async function hasValidCloudSession(): Promise<boolean> {
  if (!cloud) return false;
  try {
    const raw = localStorage.getItem(MFA_TS_KEY);
    const verifiedAt = raw ? Number(raw) : 0;
    if (!verifiedAt || Date.now() - verifiedAt > SESSION_MAX_AGE_MS) {
      await clearMfaSession();
      return false;
    }
    const { data: sess } = await cloud.auth.getSession();
    if (!sess.session) {
      await clearMfaSession();
      return false;
    }
    const { data: aal, error } =
      await cloud.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || aal?.currentLevel !== "aal2") {
      await clearMfaSession();
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
export async function api(op: string, p: object = {}) {
  if (local) {
    const res = await fetch("/local", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, p }),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    return data;
  }
  if (!cloud) throw Error("Cloud configuration required.");
  const { data, error } = await cloud.functions.invoke("workforce", {
    body: { op, p },
  });
  if (error || data?.error) throw Error(data?.error || error.message);
  return data;
}
export const rupees = (v: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    v / 100,
  );
export function paise(s: string) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s))
    throw Error("Enter rupees with up to two decimal places.");
  const [whole, part = ""] = s.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}
export const time = (s: string) =>
  s
    ? new Date(s).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
export const date = (n = 0) =>
  new Date(Date.now() + 330 * 60000 + n * 86400000).toISOString().slice(0, 10);
