import { Hono } from "hono";
import type { DatabaseContext } from "./db/client.ts";
import {
  originGuard,
  rateLimit,
  securityHeaders,
  type AuthVerifier,
} from "./middleware/security.ts";
import { healthRoutes } from "./routes/health.ts";
import { moduleRoutes } from "./routes/modules.ts";

export function createApp(
  database: DatabaseContext,
  options: {
    allowedOrigin?: string;
    verifyAuth?: AuthVerifier;
    maxRequestsPerMinute?: number;
  } = {},
) {
  const app = new Hono();

  app.use("*", securityHeaders);
  app.use("*", rateLimit(options.maxRequestsPerMinute ?? 120));
  app.use("*", originGuard(options.allowedOrigin));

  app.route("/", healthRoutes(database));
  app.route("/api/v1", moduleRoutes(database, options.verifyAuth));

  app.notFound((c) => c.json({ error: "Not found." }, 404));
  app.onError((_err, c) =>
    c.json({ error: "Unable to process request." }, 500),
  );

  return app;
}
