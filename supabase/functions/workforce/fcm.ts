/**
 * Zero-dependency Firebase Cloud Messaging (FCM) HTTP v1 sender.
 * Uses Web Crypto RS256 JWT assertion to exchange for a short-lived Google OAuth2
 * access token. Safely no-ops whenever FCM_SERVICE_ACCOUNT_JSON is not configured.
 */

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

function b64url(input: Uint8Array | string): string {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getAccessToken(sa: ServiceAccount): Promise<string | null> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60000) {
    return cachedToken.token;
  }
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signingInput = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput),
  );
  const jwt = `${signingInput}.${b64url(new Uint8Array(sig))}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;
  cachedToken = {
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3500) * 1000,
  };
  return json.access_token;
}

export async function sendFcmNotification(
  serviceAccountJson: string,
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, string> = {},
): Promise<{ sent: number; failed: number; enabled: boolean }> {
  if (!serviceAccountJson || !tokens.length) {
    return { sent: 0, failed: 0, enabled: Boolean(serviceAccountJson) };
  }
  let sa: ServiceAccount;
  try {
    sa = JSON.parse(serviceAccountJson);
    if (!sa.project_id || !sa.client_email || !sa.private_key) {
      return { sent: 0, failed: 0, enabled: false };
    }
  } catch {
    return { sent: 0, failed: 0, enabled: false };
  }
  const accessToken = await getAccessToken(sa);
  if (!accessToken) return { sent: 0, failed: tokens.length, enabled: true };
  let sent = 0,
    failed = 0;
  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
  await Promise.all(
    tokens.slice(0, 50).map(async (token) => {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title, body },
              data,
              android: {
                priority: "HIGH",
                notification: {
                  channel_id: "dripzy_alerts",
                  color: "#edb34e",
                },
              },
            },
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) sent++;
        else failed++;
      } catch {
        failed++;
      }
    }),
  );
  return { sent, failed, enabled: true };
}
