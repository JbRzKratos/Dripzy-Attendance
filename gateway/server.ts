import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { BlockList, isIPv4 } from "node:net";
import { createHmac } from "node:crypto";
import { gateway, type Backend } from "./core.ts";
import { pathToFileURL } from "node:url";
export function start(backend: Backend) {
  const { LAN_IP, LAN_CIDR, TLS_KEY, TLS_CERT, GATEWAY_ID, STAFF_WIFI } =
    process.env;
  if (
    !LAN_IP ||
    !LAN_CIDR ||
    !TLS_KEY ||
    !TLS_CERT ||
    !GATEWAY_ID ||
    !STAFF_WIFI
  )
    throw Error("Configure gateway environment first");
  const [subnet, bits] = LAN_CIDR.split("/");
  const privateIPs = new BlockList();
  privateIPs.addSubnet("10.0.0.0", 8);
  privateIPs.addSubnet("192.168.0.0", 16);
  privateIPs.addSubnet("172.16.0.0", 12);
  if (!isIPv4(LAN_IP) || !privateIPs.check(LAN_IP) || Number(bits) < 16)
    throw Error("Require a private IPv4 LAN");
  const allowed = new BlockList();
  allowed.addSubnet(subnet, Number(bits));
  if (!allowed.check(LAN_IP)) throw Error("Check subnet");
  const work = gateway(backend, GATEWAY_ID, STAFF_WIFI);
  const server = createServer(
    {
      key: readFileSync(TLS_KEY),
      cert: readFileSync(TLS_CERT),
      minVersion: "TLSv1.2",
      requestTimeout: 15000,
    },
    async (req, res) => {
      const ip = req.socket.remoteAddress!;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      if (
        !allowed.check(ip) ||
        req.headers.origin ||
        req.method !== "POST" ||
        req.url !== "/" ||
        req.headers["content-type"] !== "application/json"
      ) {
        res.writeHead(403).end("{}");
        return;
      }
      try {
        let raw = "";
        for await (const part of req) {
          raw += part;
          if (raw.length > 850000) throw Error("Upload too large");
        }
        const result = await work(JSON.parse(raw), ip);
        res.end(JSON.stringify(result));
      } catch (e) {
        const msg = (e as Error).message;
        res
          .writeHead(msg === "Session expired" ? 401 : 400)
          .end(
            JSON.stringify({
              error:
                /^(Invalid credentials|Current password is incorrect|New password must be|Request unavailable|Only pending requests|Invalid push token|Next action|Challenge expired|Session expired|Use your staff|Slow down|No open scheduled|Complete shift rules|Shift changed)/.test(
                  msg,
                )
                  ? msg
                  : "Unable to process request. Check your connection or request review.",
            }),
          );
      }
    },
  );
  server.listen(8443, LAN_IP, () =>
    console.log("Gateway listening on authorized interface"),
  );
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { GATEWAY_SECRET, EDGE_URL, GATEWAY_ID } = process.env;
  if (
    !GATEWAY_SECRET ||
    GATEWAY_SECRET.length < 40 ||
    !EDGE_URL?.startsWith("https://") ||
    !GATEWAY_ID
  )
    throw Error("Missing cloud gateway configuration");
  const send = async (op: string, p: object) => {
    const body = JSON.stringify({
      op,
      p,
      gateway: GATEWAY_ID,
      nonce: crypto.randomUUID(),
      time: Date.now(),
    });
    const sig = createHmac("sha256", GATEWAY_SECRET).update(body).digest("hex");
    const res = await fetch(EDGE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-gateway": sig },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json()) as any;
    if (!res.ok || data?.error)
      throw Error(
        typeof data?.error === "string" && data.error
          ? data.error
          : "Cloud request failed",
      );
    return data;
  };
  start({
    call: (op, p, uid) => send("staff", { op, p, uid }),
    account: (_, action, code, hash, newHash) =>
      send("account", { action, code, hash, newHash }),
    store: (path, jpeg) =>
      send("upload", { path, jpeg: jpeg.toString("base64") }),
    discard: async () => {},
  });
}
