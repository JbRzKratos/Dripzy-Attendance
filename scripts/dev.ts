import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { database } from "./db.ts";
import { localGateway } from "./localGateway.ts";
import { start } from "../gateway/server.ts";
await (await import("node:fs/promises")).mkdir(".local", { recursive: true });
const state = await database(
  process.env.TEST_MODE === "yes" ? undefined : ".local/postgres",
);
const { db } = state;
const { backend, admin } = localGateway(state);
if (process.env.LOCAL_GATEWAY === "on") start(backend);
const host = "127.0.0.1:" + Number(process.env.PORT || 5180);
const mime: Record<string, string> = {
  js: "text/javascript",
  css: "text/css",
  html: "text/html",
  png: "image/png",
  woff2: "font/woff2",
  webmanifest: "application/manifest+json",
};
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (
    req.headers.host !== host ||
    (req.headers.origin && req.headers.origin !== "http://" + host) ||
    (req.method !== "GET" && req.headers["sec-fetch-site"] === "cross-site")
  ) {
    res.writeHead(403).end();
    return;
  }
  const url = req.url?.split("?")[0] || "/";
  if (
    url === "/local" &&
    req.method === "POST" &&
    req.headers.origin === "http://" + host &&
    req.headers["content-type"] === "application/json"
  ) {
    res.setHeader("Content-Type", "application/json");
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 200000) throw Error("Request too large");
      }
      const { op, p } = JSON.parse(body);
      res.end(JSON.stringify(await admin(op, p)));
    } catch (e) {
      res.writeHead(400).end(JSON.stringify({ error: (e as Error).message }));
    }
    return;
  }
  if (
    req.method !== "GET" ||
    !/^\/[a-zA-Z0-9._/-]*$/.test(url) ||
    url.includes("..")
  ) {
    res.writeHead(404).end();
    return;
  }
  try {
    const file = url === "/" ? "/index.html" : url;
    const content = await readFile("dist" + file);
    res.setHeader(
      "Content-Type",
      mime[file.split(".").pop()!] || "application/octet-stream",
    );
    res.end(content);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(Number(host.split(":")[1]), "127.0.0.1", () =>
  console.log("Dripzy local development · http://" + host),
);
process.on("SIGINT", () =>
  server.close(async () => {
    await db.close();
    process.exit();
  }),
);
