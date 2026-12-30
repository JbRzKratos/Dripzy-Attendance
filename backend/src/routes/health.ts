import { Hono } from "hono";
import type { DatabaseContext } from "../db/client.ts";

export function healthRoutes(database: DatabaseContext) {
  const router = new Hono();

  router.get("/health", (c) =>
    c.json({
      ok: true,
      service: "dripzy-backend",
      runtime: "bun",
      framework: "hono",
      orm: "drizzle",
      database: database.driver,
    }),
  );

  router.get("/api/v1/meta", (c) =>
    c.json({
      name: "DRIPZY Workforce API",
      version: "0.1.0",
      database: database.driver,
      timezone: "Asia/Kolkata",
      currency: "INR",
      modules: [
        "auth-access",
        "employees",
        "attendance",
        "face-liveness",
        "wifi-restriction",
        "shifts-roster",
        "week-offs",
        "leave",
        "salary-advances",
        "payroll",
        "reports-analytics",
        "cloud-storage",
        "notifications",
        "admin-settings",
        "security-audit",
      ],
    }),
  );

  return router;
}
