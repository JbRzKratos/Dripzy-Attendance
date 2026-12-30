import type { MiddlewareHandler } from "hono";

export interface AuthenticatedActor {
  uid: string;
  role: "owner" | "manager" | "staff";
  branch: string;
  aal: "aal1" | "aal2";
  mfaVerifiedAtSec?: number;
}

export type AuthVerifier = (token: string) => Promise<AuthenticatedActor | null>;

const MFA_MAX_AGE_SECONDS = 24 * 60 * 60;

export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.header("Cache-Control", "no-store");
};

export function originGuard(allowedOrigin?: string): MiddlewareHandler {
  return async (c, next) => {
    const origin = c.req.header("origin");
    if (origin && allowedOrigin && origin !== allowedOrigin) {
      return c.json({ error: "Origin not allowed." }, 403);
    }
    if (origin && allowedOrigin && origin === allowedOrigin) {
      c.header("Access-Control-Allow-Origin", allowedOrigin);
      c.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
      c.header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    }
    if (c.req.method === "OPTIONS") {
      return c.body(null, 204);
    }
    await next();
  };
}

/**
 * Bounded in-memory per-IP rate limiter (default 120 req/min).
 */
export function rateLimit(maxPerMinute = 120): MiddlewareHandler {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const MAX_KEYS = 5000;

  return async (c, next) => {
    const now = Date.now();
    const ip =
      c.req.header("cf-connecting-ip") ??
      c.req.header("x-real-ip") ??
      "local";

    let entry = buckets.get(ip);
    if (!entry || entry.resetAt <= now) {
      if (!buckets.has(ip) && buckets.size >= MAX_KEYS) {
        const oldest = buckets.keys().next().value;
        if (oldest) buckets.delete(oldest);
      }
      entry = { count: 0, resetAt: now + 60_000 };
    }
    entry.count += 1;
    buckets.set(ip, entry);

    if (entry.count > maxPerMinute) {
      return c.json({ error: "Too many requests. Please slow down." }, 429);
    }
    await next();
  };
}

/**
 * Fail-closed authentication middleware.
 * - Never accepts unverified Bearer strings.
 * - Enforces AAL2 MFA and server-side 24-hour MFA max age for owner/manager.
 * - Attaches verified actor to Hono context for branch-scoped queries.
 */
export function requireAuth(verifier?: AuthVerifier): MiddlewareHandler<{
  Variables: { actor: AuthenticatedActor };
}> {
  return async (c, next) => {
    if (!verifier) {
      return c.json(
        { error: "Authentication verifier is not configured." },
        503,
      );
    }
    const header = c.req.header("authorization") ?? "";
    if (!header.startsWith("Bearer ")) {
      return c.json({ error: "Authentication required." }, 401);
    }
    const token = header.slice(7).trim();
    if (!token) {
      return c.json({ error: "Authentication required." }, 401);
    }
    let actor: AuthenticatedActor | null = null;
    try {
      actor = await verifier(token);
    } catch {
      actor = null;
    }
    if (!actor) {
      return c.json({ error: "Invalid or expired session." }, 401);
    }
    if (actor.role === "owner" || actor.role === "manager") {
      if (actor.aal !== "aal2") {
        return c.json({ error: "MFA required." }, 403);
      }
      if (
        actor.mfaVerifiedAtSec &&
        Date.now() / 1000 - actor.mfaVerifiedAtSec > MFA_MAX_AGE_SECONDS
      ) {
        return c.json({ error: "MFA session expired." }, 401);
      }
    }
    c.set("actor", actor);
    await next();
  };
}
