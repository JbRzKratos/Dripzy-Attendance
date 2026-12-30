import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createApp } from "../src/app.ts";
import { createDatabase } from "../src/db/client.ts";
import { branches, organizations } from "../src/db/schema.ts";
import type { AuthenticatedActor } from "../src/middleware/security.ts";

const database = createDatabase(); // in-memory PGlite
let branchA = "";
let branchB = "";

const tokens = new Map<string, AuthenticatedActor>();
const verifyAuth = async (token: string) => tokens.get(token) ?? null;

const app = createApp(database, {
  allowedOrigin: "http://127.0.0.1:4321",
  verifyAuth,
  maxRequestsPerMinute: 30,
});

beforeAll(async () => {
  await database.ensureLocalSchema();
  const [org] = await database.db
    .insert(organizations)
    .values({ name: "DRIPZY" })
    .returning();
  const [a] = await database.db
    .insert(branches)
    .values({
      org: org.id,
      name: "Dripzy_Kitchen",
      address: "Tiruvallur, Tamil Nadu",
      wifi: "DRIPZY",
      opens: "11:00",
      closes: "22:00",
      headcount: null,
    })
    .returning();
  const [b] = await database.db
    .insert(branches)
    .values({
      org: org.id,
      name: "Other_Branch",
      address: "Chennai",
      wifi: "OTHER",
      opens: "10:00",
      closes: "20:00",
      headcount: 5,
    })
    .returning();
  branchA = a.id;
  branchB = b.id;

  tokens.set("valid-owner-aal2", {
    uid: "00000000-0000-0000-0000-000000000001",
    role: "owner",
    branch: branchA,
    aal: "aal2",
    mfaVerifiedAtSec: Math.floor(Date.now() / 1000),
  });
  tokens.set("owner-aal1-only", {
    uid: "00000000-0000-0000-0000-000000000001",
    role: "owner",
    branch: branchA,
    aal: "aal1",
  });
  tokens.set("owner-expired-mfa", {
    uid: "00000000-0000-0000-0000-000000000001",
    role: "owner",
    branch: branchA,
    aal: "aal2",
    mfaVerifiedAtSec: Math.floor(Date.now() / 1000) - 25 * 60 * 60,
  });
});

afterAll(async () => {
  await database.close();
});

describe("DRIPZY hardened Bun + Hono + Drizzle (PGlite) backend", () => {
  test("GET /health returns ok with full security headers", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.database).toBe("pglite");
  });

  test("GET /api/v1/meta lists all 15 modules", async () => {
    const res = await app.request("/api/v1/meta");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.modules.length).toBe(15);
  });

  test("rejects disallowed Origin header with 403", async () => {
    const res = await app.request("/health", {
      headers: { origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
  });

  test("missing or fake bearer tokens are rejected with 401 (no stub bypass)", async () => {
    for (const path of ["/api/v1/branches", "/api/v1/shifts", "/api/v1/employees"]) {
      expect((await app.request(path)).status).toBe(401);
      expect(
        (
          await app.request(path, {
            headers: { authorization: "Bearer arbitrary-fake-token-123456789" },
          })
        ).status,
      ).toBe(401);
    }
  });

  test("unconfigured auth verifier fails closed with 503", async () => {
    const unconfigured = createApp(database);
    const res = await unconfigured.request("/api/v1/branches", {
      headers: { authorization: "Bearer anything-here-123456" },
    });
    expect(res.status).toBe(503);
  });

  test("owner with AAL1 only is blocked with 403 (MFA required)", async () => {
    const res = await app.request("/api/v1/branches", {
      headers: { authorization: "Bearer owner-aal1-only" },
    });
    expect(res.status).toBe(403);
  });

  test("owner with expired >24h MFA is rejected with 401", async () => {
    const res = await app.request("/api/v1/branches", {
      headers: { authorization: "Bearer owner-expired-mfa" },
    });
    expect(res.status).toBe(401);
  });

  test("AAL2 owner sees only their own branch (strict tenant isolation)", async () => {
    const res = await app.request("/api/v1/branches", {
      headers: { authorization: "Bearer valid-owner-aal2" },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items.length).toBe(1);
    expect(body.items[0].id).toBe(branchA);
    expect(body.items[0].id).not.toBe(branchB);
    expect(body.items[0].name).toBe("Dripzy_Kitchen");
    expect(body.items[0].headcount).toBeNull();
  });

  test("unknown route returns JSON 404", async () => {
    const res = await app.request("/nope");
    expect(res.status).toBe(404);
  });

  test("rate limiter returns 429 when exceeded", async () => {
    const tight = createApp(database, { maxRequestsPerMinute: 2 });
    expect((await tight.request("/health")).status).toBe(200);
    expect((await tight.request("/health")).status).toBe(200);
    expect((await tight.request("/health")).status).toBe(429);
  });
});
