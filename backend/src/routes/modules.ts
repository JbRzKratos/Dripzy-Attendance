import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { DatabaseContext } from "../db/client.ts";
import { branches, employees, shifts } from "../db/schema.ts";
import {
  requireAuth,
  type AuthenticatedActor,
  type AuthVerifier,
} from "../middleware/security.ts";

/**
 * Branch-scoped REST routes backed by Drizzle ORM (PGlite locally, PostgreSQL in production).
 * Fail-closed: rejects unauthenticated, non-AAL2 admin, and cross-branch access.
 */
export function moduleRoutes(
  database: DatabaseContext,
  verifyAuth?: AuthVerifier,
) {
  const router = new Hono<{ Variables: { actor: AuthenticatedActor } }>();

  router.use("*", requireAuth(verifyAuth));

  router.get("/branches", async (c) => {
    const actor = c.get("actor");
    const items = await database.db
      .select()
      .from(branches)
      .where(eq(branches.id, actor.branch));
    return c.json({ items });
  });

  router.get("/shifts", async (c) => {
    const actor = c.get("actor");
    const items = await database.db
      .select()
      .from(shifts)
      .where(eq(shifts.branch, actor.branch));
    return c.json({ items });
  });

  router.get("/employees", async (c) => {
    const actor = c.get("actor");
    const items = await database.db
      .select({
        id: employees.id,
        code: employees.code,
        name: employees.name,
        status: employees.status,
        joined: employees.joined,
      })
      .from(employees)
      .where(eq(employees.branch, actor.branch));
    return c.json({ items });
  });

  return router;
}
