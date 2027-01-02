import { createServer, type Server as HttpsServer } from "node:https";
import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { BlockList, isIPv4 } from "node:net";
import { createHmac, X509Certificate } from "node:crypto";
import { gateway, type Backend } from "./core.ts";
import { pathToFileURL } from "node:url";

const DISCOVERY_PORT = 8444;
const HTTPS_PORT = 8443;

export function normalizeIp(raw: string | undefined): string {
  if (!raw) return "";
  return raw.startsWith("::ffff:") ? raw.slice(7) : raw;
}

export function isPrivateIpv4(ip: string): boolean {
  if (!isIPv4(ip)) return false;
  const parts = ip.split(".").map(Number);
  if (parts[0] === 10) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  return false;
}

export function detectLanInterfaces(): Array<{ name: string; ip: string; cidr: string }> {
  const result: Array<{ name: string; ip: string; cidr: string }> = [];
  const skip = /loopback|vethernet|wsl|docker|virtualbox|vmware|hyper-v|tun|tap/i;
  const ifaces = networkInterfaces();
  for (const [name, list] of Object.entries(ifaces)) {
    if (!list || skip.test(name)) continue;
    for (const entry of list) {
      if (entry.family === "IPv4" && !entry.internal && isPrivateIpv4(entry.address)) {
        const octets = entry.address.split(".");
        result.push({
          name,
          ip: entry.address,
          cidr: `${octets[0]}.${octets[1]}.${octets[2]}.0/24`,
        });
      }
    }
  }
  return result;
}

export function buildAllowedBlockList(
  lanCidrs: string[],
  extraCidr?: string,
): BlockList {
  const allowed = new BlockList();
  for (const cidr of lanCidrs) {
    const [net, bits] = cidr.split("/");
    if (isIPv4(net) && Number(bits) >= 16) {
      allowed.addSubnet(net, Number(bits));
    }
  }
  if (extraCidr && extraCidr.includes("/")) {
    const [net, bits] = extraCidr.split("/");
    if (isIPv4(net) && Number(bits) >= 16) {
      allowed.addSubnet(net, Number(bits));
    }
  }
  return allowed;
}

export function certCoversIps(certPem: string, ips: string[]): boolean {
  try {
    const x509 = new X509Certificate(certPem);
    const san = x509.subjectAltName ?? "";
    const validTo = Date.parse(x509.validTo);
    if (!Number.isFinite(validTo) || validTo - Date.now() < 7 * 86400000) {
      return false;
    }
    return ips.every((ip) => san.includes(`IP Address:${ip}`));
  } catch {
    return false;
  }
}

function findOpenSsl(): string | null {
  const candidates = [
    "openssl",
    "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
    "C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe",
  ];
  for (const cmd of candidates) {
    try {
      execFileSync(cmd, ["version"], { stdio: "ignore", timeout: 4000 });
      return cmd;
    } catch {}
  }
  return null;
}

/**
 * Re-signs gateway.crt with the EXISTING private CA (ca.crt + ca.key) so
 * every active Ethernet/Wi-Fi IPv4 works over strict CA-pinned HTTPS without
 * ever needing to reinstall a certificate on staff phones.
 */
function ensureServerCert(
  tlsCertPath: string,
  tlsKeyPath: string,
  ips: string[],
): boolean {
  if (!ips.length) return false;
  try {
    const currentPem = readFileSync(tlsCertPath, "utf8");
    if (certCoversIps(currentPem, ips)) return false;
  } catch {
    // Missing cert -> try to generate
  }
  const dir = dirname(tlsCertPath);
  const caCert = join(dir, "ca.crt");
  const caKey = join(dir, "ca.key");
  if (!existsSync(caCert) || !existsSync(caKey)) return false;
  const openssl = findOpenSsl();
  if (!openssl) {
    console.warn("OpenSSL not found; keeping existing TLS cert for now.");
    return false;
  }
  const sanEntries = Array.from(
    new Set([
      ...ips.map((ip) => `IP:${ip}`),
      "IP:192.168.1.3",
      "DNS:dripzy-gateway.local",
    ]),
  ).join(",");
  const extPath = join(dir, "ext.cnf");
  const csrPath = join(dir, "gateway.csr");
  writeFileSync(
    extPath,
    [
      "[req]",
      "distinguished_name = dn",
      "[dn]",
      "[v3_srv]",
      "basicConstraints = CA:FALSE",
      "keyUsage = critical,digitalSignature,keyEncipherment",
      "extendedKeyUsage = serverAuth",
      `subjectAltName = ${sanEntries}`,
      "",
    ].join("\n"),
  );
  execFileSync(
    openssl,
    ["req", "-new", "-key", tlsKeyPath, "-subj", `/CN=${ips[0]}`, "-out", csrPath],
    { stdio: "ignore", timeout: 10000 },
  );
  execFileSync(
    openssl,
    [
      "x509",
      "-req",
      "-in",
      csrPath,
      "-CA",
      caCert,
      "-CAkey",
      caKey,
      "-CAcreateserial",
      "-out",
      tlsCertPath,
      "-days",
      "365",
      "-sha256",
      "-extensions",
      "v3_srv",
      "-extfile",
      extPath,
    ],
    { stdio: "ignore", timeout: 10000 },
  );
  console.log(`TLS cert refreshed for active LAN IP(s): ${ips.join(", ")}`);
  return true;
}

export function start(backend: Backend, options: { discoveryPort?: number; httpsPort?: number } = {}) {
  const { LAN_IP, LAN_CIDR, TLS_KEY, TLS_CERT, GATEWAY_ID, STAFF_WIFI } =
    process.env;
  if (!TLS_KEY || !TLS_CERT || !GATEWAY_ID || !STAFF_WIFI) {
    throw Error("Configure gateway environment first");
  }

  const autoMode = !LAN_IP || LAN_IP.toLowerCase() === "auto" || LAN_IP === "0.0.0.0";
  const detected = detectLanInterfaces();
  const activeIps = detected.map((d) => d.ip);
  const activeCidrs = Array.from(new Set(detected.map((d) => d.cidr)));

  if (!autoMode) {
    const privateIPs = new BlockList();
    privateIPs.addSubnet("10.0.0.0", 8);
    privateIPs.addSubnet("192.168.0.0", 16);
    privateIPs.addSubnet("172.16.0.0", 12);
    const bits = Number((LAN_CIDR ?? "").split("/")[1]);
    if (!isIPv4(LAN_IP!) || !privateIPs.check(LAN_IP!) || bits < 16) {
      throw Error("Require a private IPv4 LAN");
    }
    const fixedAllowed = buildAllowedBlockList([], LAN_CIDR);
    if (!fixedAllowed.check(LAN_IP!)) throw Error("Check subnet");
  } else if (activeIps.length > 0) {
    try {
      ensureServerCert(TLS_CERT, TLS_KEY, activeIps);
    } catch (e) {
      console.warn("Could not refresh TLS cert automatically:", (e as Error).message);
    }
  }

  let allowed = autoMode
    ? buildAllowedBlockList(activeCidrs, LAN_CIDR)
    : buildAllowedBlockList([], LAN_CIDR);
  let lastIpKey = activeIps.slice().sort().join(",");

  const work = gateway(backend, GATEWAY_ID, STAFF_WIFI);
  const server: HttpsServer = createServer(
    {
      key: readFileSync(TLS_KEY),
      cert: readFileSync(TLS_CERT),
      minVersion: "TLSv1.2",
      requestTimeout: 15000,
    },
    async (req, res) => {
      const ip = normalizeIp(req.socket.remoteAddress);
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

  const httpsPort = options.httpsPort ?? HTTPS_PORT;
  const bindHost = autoMode ? "0.0.0.0" : LAN_IP!;
  server.listen(httpsPort, bindHost, () =>
    console.log(
      autoMode
        ? `Gateway listening on ALL LAN interfaces (port ${httpsPort}) — active IPs: ${activeIps.join(", ") || "waiting for network"}`
        : "Gateway listening on authorized interface",
    ),
  );

  // Zero-dependency UDP LAN auto-discovery responder (works across Ethernet & Wi-Fi!)
  let udp: ReturnType<typeof createSocket> | null = null;
  let watchTimer: ReturnType<typeof setInterval> | null = null;
  if (autoMode && (options.discoveryPort ?? DISCOVERY_PORT) > 0) {
    const dPort = options.discoveryPort ?? DISCOVERY_PORT;
    udp = createSocket({ type: "udp4", reuseAddr: true });
    udp.on("message", (msg, rinfo) => {
      if (msg.toString("utf8").trim() !== "DRIPZY_DISCOVER") return;
      if (!allowed.check(rinfo.address)) return;
      const current = detectLanInterfaces();
      const oct = rinfo.address.split(".");
      const match =
        current.find((i) => i.cidr === `${oct[0]}.${oct[1]}.${oct[2]}.0/24`) ??
        current[0];
      if (!match) return;
      const bound = server.address();
      const actualPort =
        typeof bound === "object" && bound && bound.port > 0
          ? bound.port
          : httpsPort;
      const reply = Buffer.from(
        JSON.stringify({
          service: "dripzy-gateway",
          ip: match.ip,
          port: actualPort,
          id: GATEWAY_ID,
        }),
      );
      udp?.send(reply, rinfo.port, rinfo.address);
    });
    udp.on("error", (err) => {
      console.warn("UDP discovery paused:", err.message);
    });
    udp.bind(dPort, "0.0.0.0", () => {
      console.log(`UDP LAN auto-discovery active on port ${dPort}`);
    });

    // Periodically watch for LAN <-> Wi-Fi switches or DHCP IP changes and hot-refresh TLS!
    watchTimer = setInterval(() => {
      const next = detectLanInterfaces();
      const nextIps = next.map((d) => d.ip);
      const nextKey = nextIps.slice().sort().join(",");
      if (nextKey === lastIpKey) return;
      lastIpKey = nextKey;
      allowed = buildAllowedBlockList(
        Array.from(new Set(next.map((d) => d.cidr))),
        LAN_CIDR,
      );
      if (nextIps.length > 0) {
        try {
          const refreshed = ensureServerCert(TLS_CERT, TLS_KEY, nextIps);
          if (refreshed) {
            server.setSecureContext({
              key: readFileSync(TLS_KEY),
              cert: readFileSync(TLS_CERT),
              minVersion: "TLSv1.2",
            });
          }
        } catch (e) {
          console.warn("Hot cert refresh failed:", (e as Error).message);
        }
      }
      console.log(`Network changed — active LAN IP(s): ${nextIps.join(", ") || "none"}`);
    }, 15000);
    watchTimer.unref?.();
  }

  server.on("close", () => {
    if (watchTimer) clearInterval(watchTimer);
    try {
      udp?.close();
    } catch {}
  });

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
