import { test } from "node:test";
import assert from "node:assert/strict";
import { createSocket } from "node:dgram";
import { X509Certificate } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import {
  normalizeIp,
  isPrivateIpv4,
  detectLanInterfaces,
  buildAllowedBlockList,
  certCoversIps,
  start,
} from "../gateway/server.ts";

function findOpenSsl(): string {
  for (const cmd of [
    "openssl",
    "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
    "C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe",
  ]) {
    try {
      execFileSync(cmd, ["version"], { stdio: "ignore", timeout: 4000 });
      return cmd;
    } catch {}
  }
  throw Error("OpenSSL not available for test");
}

function makeTempTls(ips: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "dripzy-gw-test-"));
  const openssl = findOpenSsl();
  const san = ips.map((ip) => `IP:${ip}`).join(",");
  const ext = join(dir, "ext.cnf");
  writeFileSync(
    ext,
    [
      "[req]",
      "distinguished_name = dn",
      "[dn]",
      "[v3_ca]",
      "basicConstraints = critical,CA:TRUE",
      "keyUsage = critical,keyCertSign,cRLSign",
      "[v3_srv]",
      "basicConstraints = CA:FALSE",
      "keyUsage = critical,digitalSignature,keyEncipherment",
      "extendedKeyUsage = serverAuth",
      `subjectAltName = ${san}`,
      "",
    ].join("\n"),
  );
  const caKey = join(dir, "ca.key");
  const caCert = join(dir, "ca.crt");
  const srvKey = join(dir, "gateway.key");
  const srvCsr = join(dir, "gateway.csr");
  const srvCert = join(dir, "gateway.crt");
  execFileSync(openssl, ["genrsa", "-out", caKey, "2048"], { stdio: "ignore" });
  execFileSync(
    openssl,
    [
      "req",
      "-x509",
      "-new",
      "-nodes",
      "-key",
      caKey,
      "-sha256",
      "-days",
      "30",
      "-subj",
      "/CN=DRIPZY-Test-CA",
      "-extensions",
      "v3_ca",
      "-config",
      ext,
      "-out",
      caCert,
    ],
    { stdio: "ignore" },
  );
  execFileSync(openssl, ["genrsa", "-out", srvKey, "2048"], { stdio: "ignore" });
  execFileSync(
    openssl,
    ["req", "-new", "-key", srvKey, "-subj", `/CN=${ips[0]}`, "-out", srvCsr],
    { stdio: "ignore" },
  );
  execFileSync(
    openssl,
    [
      "x509",
      "-req",
      "-in",
      srvCsr,
      "-CA",
      caCert,
      "-CAkey",
      caKey,
      "-CAcreateserial",
      "-out",
      srvCert,
      "-days",
      "30",
      "-sha256",
      "-extensions",
      "v3_srv",
      "-extfile",
      ext,
    ],
    { stdio: "ignore" },
  );
  return { dir, caCert, caKey, srvKey, srvCert };
}

test("gateway helper functions validate private LAN IPs, normalization, and CIDR allowlist", () => {
  assert.equal(normalizeIp("::ffff:192.168.1.7"), "192.168.1.7");
  assert.equal(normalizeIp("192.168.1.7"), "192.168.1.7");
  assert.equal(normalizeIp(undefined), "");

  assert.equal(isPrivateIpv4("10.0.0.15"), true);
  assert.equal(isPrivateIpv4("172.16.4.1"), true);
  assert.equal(isPrivateIpv4("172.31.255.254"), true);
  assert.equal(isPrivateIpv4("192.168.1.3"), true);
  assert.equal(isPrivateIpv4("192.168.0.105"), true);
  assert.equal(isPrivateIpv4("172.32.0.1"), false);
  assert.equal(isPrivateIpv4("8.8.8.8"), false);
  assert.equal(isPrivateIpv4("127.0.0.1"), false);
  assert.equal(isPrivateIpv4("not-an-ip"), false);

  const allowed = buildAllowedBlockList(["192.168.1.0/24"], "192.168.0.0/24");
  assert.equal(allowed.check("192.168.1.42"), true);
  assert.equal(allowed.check("192.168.0.12"), true);
  assert.equal(allowed.check("10.99.1.5"), false);
  assert.equal(allowed.check("8.8.8.8"), false);

  const ifaces = detectLanInterfaces();
  for (const iface of ifaces) {
    assert.equal(isPrivateIpv4(iface.ip), true);
    assert.match(iface.cidr, /^\d+\.\d+\.\d+\.0\/24$/);
  }
});

test("certCoversIps checks SAN entries and auto-mode UDP discovery replies cleanly", async (t) => {
  const ifaces = detectLanInterfaces();
  assert.ok(ifaces.length > 0, "Expected at least one private LAN interface");
  const tls = makeTempTls(["192.168.250.250"]);
  t.after(() => rmSync(tls.dir, { recursive: true, force: true }));

  const oldPem = readFileSync(tls.srvCert, "utf8");
  assert.equal(certCoversIps(oldPem, ["192.168.250.250"]), true);
  assert.equal(certCoversIps(oldPem, [ifaces[0].ip]), false);

  // Pick a free UDP port for discovery test
  const probeSock = createSocket("udp4");
  await new Promise<void>((resolve) => probeSock.bind(0, "127.0.0.1", resolve));
  const discoveryPort = probeSock.address().port;
  await new Promise<void>((resolve) => probeSock.close(() => resolve()));

  const prevEnv = {
    LAN_IP: process.env.LAN_IP,
    LAN_CIDR: process.env.LAN_CIDR,
    TLS_KEY: process.env.TLS_KEY,
    TLS_CERT: process.env.TLS_CERT,
    GATEWAY_ID: process.env.GATEWAY_ID,
    STAFF_WIFI: process.env.STAFF_WIFI,
  };
  t.after(() => {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  process.env.LAN_IP = "auto";
  process.env.LAN_CIDR = "127.0.0.0/24";
  process.env.TLS_KEY = tls.srvKey;
  process.env.TLS_CERT = tls.srvCert;
  process.env.GATEWAY_ID = "gw-test-auto";
  process.env.STAFF_WIFI = "DRIPZY";

  const server = start(
    {
      call: async () => ({}),
      account: async () => ({}),
      store: async () => {},
      discard: async () => {},
    },
    { httpsPort: 0, discoveryPort },
  );
  await new Promise<void>((resolve) => {
    if (server.listening) resolve();
    else server.once("listening", resolve);
  });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const addr = server.address();
  const httpsPort = typeof addr === "object" && addr ? addr.port : 0;
  assert.ok(httpsPort > 0);

  // Verify gateway.crt was auto-refreshed with active LAN IP while preserving the existing CA
  const newPem = readFileSync(tls.srvCert, "utf8");
  assert.equal(certCoversIps(newPem, ifaces.map((i) => i.ip)), true);
  const caX509 = new X509Certificate(readFileSync(tls.caCert, "utf8"));
  const srvX509 = new X509Certificate(newPem);
  assert.equal(srvX509.checkIssued(caX509), true);

  // Verify UDP discovery responds to DRIPZY_DISCOVER and ignores junk packets
  const client = createSocket("udp4");
  await new Promise<void>((resolve) => client.bind(0, "127.0.0.1", resolve));
  t.after(() => client.close());

  // Send non-matching packet and assert no reply within 200ms
  let unexpected = false;
  const onJunk = () => {
    unexpected = true;
  };
  client.on("message", onJunk);
  client.send(Buffer.from("HELLO_STRANGER"), discoveryPort, "127.0.0.1");
  await new Promise((r) => setTimeout(r, 200));
  client.off("message", onJunk);
  assert.equal(unexpected, false);

  // Send DRIPZY_DISCOVER and verify JSON payload
  const reply = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("UDP discovery timeout")), 2000);
    client.once("message", (msg) => {
      clearTimeout(timer);
      resolve(JSON.parse(msg.toString("utf8")));
    });
    client.send(Buffer.from("DRIPZY_DISCOVER"), discoveryPort, "127.0.0.1");
  });

  assert.equal(reply.service, "dripzy-gateway");
  assert.equal(reply.port, httpsPort);
  assert.equal(reply.id, "gw-test-auto");
  assert.equal(isPrivateIpv4(String(reply.ip)), true);
});
