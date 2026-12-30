export const MFA_SESSION_STORAGE_KEY = "dripzy_mfa_verified_at";
export const MFA_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function markMfaVerified(now = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MFA_SESSION_STORAGE_KEY, String(now));
  } catch {
    // Ignore storage errors.
  }
}

export function clearMfaMarker(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(MFA_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function isMfaCooldownActive(
  verifiedAtMs: number,
  now = Date.now(),
  maxAgeMs = MFA_COOLDOWN_MS,
): boolean {
  if (!Number.isFinite(verifiedAtMs) || verifiedAtMs <= 0) return false;
  return now >= verifiedAtMs && now - verifiedAtMs <= maxAgeMs;
}
