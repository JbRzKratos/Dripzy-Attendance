import { createApp } from "./app.ts";
import { createDatabase } from "./db/client.ts";

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "127.0.0.1";
const allowedOrigin = process.env.ADMIN_ORIGIN ?? "http://127.0.0.1:4321";

const database = createDatabase({
  pgliteDir: process.env.DATABASE_URL ? undefined : "../.local/backend-pg",
});
await database.ensureLocalSchema();

const app = createApp(database, { allowedOrigin });

Bun.serve({
  hostname: host,
  port,
  fetch: app.fetch,
});

console.log(
  `DRIPZY backend (Bun + Hono + Drizzle/${database.driver}) listening at http://${host}:${port}`,
);
