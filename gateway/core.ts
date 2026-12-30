import {
  randomBytes,
  scrypt,
  randomInt,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import sharp from "sharp";
const derive = promisify(scrypt);
type Data = Record<string, any>;
type Session = {
  uid: string;
  device: string;
  expires: number;
  challenge?: { id: string; name: string; kind: string; expires: number };
};
export type Backend = {
  call: (op: string, p: Data, uid: string, gateway: string) => Promise<any>;
  account: (
    gateway: string,
    action: string,
    code: string,
    hash: string | null,
    newHash: string | null,
  ) => Promise<any>;
  store: (path: string, jpeg: Buffer) => Promise<void>;
  discard: (path: string) => Promise<void>;
};
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const random = () => randomBytes(32).toString("base64url");
export async function watermark(raw: string, ctx: Data) {
  if (!/^[a-zA-Z0-9+/]+=*$/.test(raw) || raw.length > 800000)
    throw Error("Invalid JPEG");
  const input = sharp(Buffer.from(raw, "base64"), {
    limitInputPixels: 4000000,
  });
  const info = await input.metadata();
  if (
    info.format !== "jpeg" ||
    !info.width ||
    !info.height ||
    Math.min(info.width, info.height) < 320
  )
    throw Error("Invalid JPEG size or type");
  const stamp = new Date(ctx.time).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
  });
  const clean = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .slice(0, 55);
  const lines = [
    "DRIPZY  ·  " + ctx.code + "  ·  Check " + ctx.kind,
    ctx.name,
    ctx.branch,
    stamp + " IST",
  ];
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="138"><rect width="720" height="138" fill="#141310" opacity=".86"/>' +
    lines
      .map(
        (s, i) =>
          '<text x="20" y="' +
          (29 + i * 31) +
          '" fill="' +
          (i === 0 ? "#ffc45f" : "white") +
          '" font-size="22" font-family="sans-serif">' +
          clean(s) +
          "</text>",
      )
      .join("") +
    "</svg>";
  const bytes = await input
    .rotate()
    .resize({ width: 720 })
    .composite([{ input: Buffer.from(svg), gravity: "south" }])
    .jpeg({ quality: 84 })
    .toBuffer();
  if (bytes.length > 600000) throw Error("Photo too large");
  return bytes;
}
export function gateway(backend: Backend, id: string, wifi: string) {
  const sessions = new Map<string, Session>(),
    attempts = new Map<string, { count: number; until: number }>();
  const MAX_SESSIONS = 500,
    MAX_ATTEMPTS = 2000;
  function limit(key: string, max: number) {
    const a = attempts.get(key) ?? { count: 0, until: Date.now() + 60000 };
    if (!attempts.has(key) && attempts.size >= MAX_ATTEMPTS) {
      const oldest = attempts.keys().next().value;
      if (oldest) attempts.delete(oldest);
    }
    if (++a.count > max) throw Error("Slow down and retry later");
    attempts.set(key, a);
  }
  return async ({ op, p = {}, device, token }: Data, ip: string) => {
    const now = Date.now();
    for (const [key, v] of sessions) if (v.expires <= now) sessions.delete(key);
    for (const [key, v] of attempts) if (v.until <= now) attempts.delete(key);
    limit(ip, 90);
    if (op === "ping") return { wifi };
    if (typeof device !== "string" || device.length < 20 || device.length > 128)
      throw Error("Invalid device");
    if (op === "login") {
      limit(ip + "-login", 8);
      const { code, password, activation } = p;
      if (
        typeof password !== "string" ||
        password.length < 10 ||
        password.length > 128 ||
        !/^DZ[0-9]+$/.test(code)
      )
        throw Error(
          "Use your staff ID and a password of at least 10 characters",
        );
      limit(ip + ":" + code, 6);
      let account;
      try {
        if (activation) {
          const salt = random();
          const key = (await derive(password, salt, 64)) as Buffer;
          account = await backend.account(
            id,
            "activate",
            code,
            digest(activation),
            salt + "." + key.toString("hex"),
          );
        } else {
          account = await backend.account(id, "login", code, null, null);
          const [salt, hash] = account.hash.split(".");
          if (
            !timingSafeEqual(
              (await derive(password, salt, 64)) as Buffer,
              Buffer.from(hash, "hex"),
            )
          )
            throw Error();
        }
      } catch {
        throw Error("Invalid credentials");
      }
      const session = random();
      for (const [k, v] of sessions)
        if (v.uid === account.uid) sessions.delete(k);
      if (sessions.size >= MAX_SESSIONS) {
        const oldest = sessions.keys().next().value;
        if (oldest) sessions.delete(oldest);
      }
      sessions.set(session, {
        uid: account.uid,
        device,
        // 30-day session; deactivated staff are still blocked immediately by DB checks.
        expires: now + 30 * 24 * 60 * 60000,
      });
      return { token: session };
    }
    const user = sessions.get(token);
    if (!user || device !== user.device) throw Error("Session expired");
    const call = (op: string, v: Data) => backend.call(op, v, user.uid, id);
    if (
      op === "snapshot" ||
      op === "request" ||
      op === "cancel_request" ||
      op === "register_push_token" ||
      op === "unregister_push_token"
    )
      return call(op, p);
    if (op === "change_password") {
      limit(ip + "-pw", 6);
      const { code, currentPassword, newPassword } = p;
      if (
        !/^DZ[0-9]+$/.test(String(code ?? "")) ||
        typeof currentPassword !== "string" ||
        typeof newPassword !== "string" ||
        newPassword.length < 10 ||
        newPassword.length > 128
      ) {
        throw Error("New password must be at least 10 characters");
      }
      const account = await backend.account(id, "login", code, null, null);
      if (account.uid !== user.uid) throw Error("Access denied");
      const [salt, hash] = String(account.hash).split(".");
      if (
        !timingSafeEqual(
          (await derive(currentPassword, salt, 64)) as Buffer,
          Buffer.from(hash, "hex"),
        )
      ) {
        throw Error("Current password is incorrect");
      }
      const newSalt = random();
      const newKey = (await derive(newPassword, newSalt, 64)) as Buffer;
      await backend.account(
        id,
        "change_password",
        code,
        null,
        newSalt + "." + newKey.toString("hex"),
      );
      const rotated = random();
      sessions.delete(token);
      sessions.set(rotated, { ...user, expires: now + 30 * 24 * 60 * 60000 });
      return { ok: true, token: rotated };
    }
    if (op === "challenge") {
      const ctx = await call("context", {});
      if (ctx.kind !== p.kind) throw Error("Next action is check " + ctx.kind);
      const c = {
        id: random(),
        name: randomInt(2) ? "Smile" : "Turn",
        kind: ctx.kind,
        expires: now + 90000,
      };
      user.challenge = c;
      return { ticket: c.id, challenge: c.name };
    }
    if (op !== "punch") throw Error("Access denied");
    const c = user.challenge;
    delete user.challenge;
    if (!c || p.ticket !== c.id || p.kind !== c.kind || now > c.expires)
      throw Error("Challenge expired");
    const ctx = await call("context", {});
    if (ctx.kind !== c.kind) throw Error("Shift changed");
    const jpeg = await watermark(p.jpeg, ctx);
    const event = crypto.randomUUID(),
      path = ctx.code + "/" + ctx.day + "/" + event + ".jpg";
    await backend.store(path, jpeg);
    // Retain staged files on uncertain database outcomes. A lost response may have committed.
    return call("punch", {
      id: event,
      day: ctx.day,
      time: ctx.time,
      kind: ctx.kind,
      challenge: c.name,
      path,
      bytes: jpeg.length,
    });
  };
}
