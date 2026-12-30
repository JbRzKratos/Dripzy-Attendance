/**
 * Contract for server-enforced DRIPZY Wi-Fi access restriction.
 * Client-side SSID checks are ONLY a UX hint and must NEVER be treated as
 * proof of network authorization. Real enforcement happens through the
 * on-premises HTTPS gateway signed with HMAC + single-use nonce + subnet check.
 */
export interface NetworkValidationStatus {
  allowed: boolean;
  verifiedBy: "gateway-hmac" | "blocked";
  message: string;
  checkedAtUtc: string;
}

export const BLOCKED_NETWORK_MESSAGE =
  "Please connect to the authorized DRIPZY Wi-Fi network to access the staff application.";

export function buildBlockedNetworkStatus(
  now = new Date(),
): NetworkValidationStatus {
  return {
    allowed: false,
    verifiedBy: "blocked",
    message: BLOCKED_NETWORK_MESSAGE,
    checkedAtUtc: now.toISOString(),
  };
}
