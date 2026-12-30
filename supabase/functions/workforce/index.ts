import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import {
  createHash,
  createHmac,
  timingSafeEqual,
  randomBytes,
} from "node:crypto";
import { Buffer } from "node:buffer";
import { r2PresignGet, r2PutObject, type R2Config } from "./r2.ts";
const env = (k: string) => Deno.env.get(k) ?? "";
const r2Config = (bucketEnv: string): R2Config | null => {
  const accountId = env("R2_ACCOUNT_ID");
  const accessKeyId = env("R2_ACCESS_KEY_ID");
  const secretAccessKey = env("R2_SECRET_ACCESS_KEY");
  const bucket = env(bucketEnv);
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
};
const serverKey =
  JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default ||
  env("SUPABASE_SERVICE_ROLE_KEY");
const db = createClient(env("SUPABASE_URL"), serverKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function rpc(name: string, p: Record<string, unknown>) {
  const { error, data } = await db.rpc(name, p);
  if (error) throw error;
  return data;
}
Deno.serve(async (req) => {
  const origin = env("ADMIN_ORIGIN");
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-headers":
      "authorization, apikey, x-client-info, content-type",
    "cache-control": "no-store",
  };
  const reply = (value: unknown, status = 200) =>
    Response.json(value, { status, headers });
  if (req.headers.has("origin") && req.headers.get("origin") !== origin)
    return reply({}, 403);
  if (req.method === "OPTIONS") return new Response("", { headers });
  if (req.method !== "POST") return reply({}, 405);
  try {
    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 900000) {
      return reply({}, 413);
    }
    const body = await req.text();
    if (body.length > 900000) return reply({}, 413);
    const { op, p = {}, gateway, nonce, time } = JSON.parse(body);
    if (gateway) {
      const key = env("GATEWAY_SECRET");
      const signature = req.headers.get("x-gateway") ?? "";
      if (
        key.length < 40 ||
        gateway !== env("GATEWAY_ID") ||
        !Number.isSafeInteger(time) ||
        Math.abs(Date.now() - time) > 30000 ||
        !/^[a-f0-9]{64}$/.test(signature) ||
        !timingSafeEqual(
          Buffer.from(signature, "hex"),
          createHmac("sha256", key).update(body).digest(),
        ) ||
        !(await rpc("consume_nonce", { g: gateway, n: nonce }))
      )
        return reply({}, 403);
      if (op === "account" && ["activate", "login"].includes(p.action))
        return reply(
          await rpc("account_action", {
            g: gateway,
            action: p.action,
            code_input: p.code,
            token_hash: p.hash,
            new_hash: p.newHash,
            admin_id: null,
          }),
        );
      if (
        op === "staff" &&
        ["snapshot", "context", "request", "punch"].includes(p.op)
      )
        return reply(
          await rpc("dripzy", { actor: p.uid, op: p.op, p: p.p, via: gateway }),
        );
      if (
        op === "upload" &&
        /^DZ\d+\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$/.test(
          p.path,
        )
      ) {
        const bytes = Buffer.from(p.jpeg, "base64");
        if (
          bytes.length > 600000 ||
          bytes[0] !== 255 ||
          bytes[1] !== 216 ||
          bytes[2] !== 255
        )
          return reply({}, 400);
        const r2 = r2Config("R2_ATTENDANCE_BUCKET");
        if (r2) {
          const put = await r2PutObject(r2, p.path, bytes, "image/jpeg");
          if (!put.ok) throw Error("R2 upload failed: " + put.status);
        } else {
          const { error } = await db.storage
            .from("attendance")
            .upload(p.path, bytes, { contentType: "image/jpeg", upsert: false });
          if (error) throw error;
        }
        return reply({ ok: true });
      }
      return reply({}, 403);
    }
    const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
    if (!token) return reply({}, 401);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user) {
      return reply({ error: "MFA required" }, 401);
    }
    let claims: {
      aal?: string;
      iat?: number;
      amr?: Array<{ method?: string; timestamp?: number }>;
    } = {};
    try {
      claims = JSON.parse(
        Buffer.from(token.split(".")[1], "base64url").toString(),
      );
    } catch {
      return reply({ error: "MFA required" }, 401);
    }
    if (claims.aal !== "aal2") {
      return reply({ error: "MFA required" }, 401);
    }
    // Enforce server-side 24-hour MFA max age (never trust client localStorage alone).
    const mfaEntry = Array.isArray(claims.amr)
      ? claims.amr
          .filter((a) => a && (a.method === "totp" || a.method === "mfa/totp"))
          .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))[0]
      : undefined;
    const mfaTimeSec = mfaEntry?.timestamp ?? claims.iat ?? 0;
    if (mfaTimeSec > 0 && Date.now() / 1000 - mfaTimeSec > 24 * 60 * 60) {
      return reply({ error: "MFA session expired. Please sign in again." }, 401);
    }
    if (op === "invite") {
      const activation = randomBytes(12).toString("base64url");
      await rpc("account_action", {
        g: null,
        action: "invite",
        code_input: p.code,
        token_hash: createHash("sha256").update(activation).digest("hex"),
        new_hash: null,
        admin_id: user.id,
      });
      return reply({ activation });
    }
    const data = await rpc("dripzy", { actor: user.id, op, p, via: null });
    if (op === "photo" && data?.path) {
      const r2 = r2Config("R2_ATTENDANCE_BUCKET");
      if (r2) {
        return reply({ url: r2PresignGet(r2, data.path, 60) });
      }
      const link = await db.storage
        .from("attendance")
        .createSignedUrl(data.path, 60);
      if (link.error) throw link.error;
      return reply({ url: link.data.signedUrl });
    }
    return reply(data);
  } catch (e) {
    const message = String(e?.message ?? "");
    const safe =
      /^(Complete shift rules|No open scheduled|Shift changed|Complete roster|Missing policy|Manual review|Select a complete cycle|Payroll locked|Review statutory|Resolve existing|Missing or split|No employees|Unsupported or inconsistent|Invalid date|No assigned day|Outside employment|Stage locked)/.test(
        message,
      );
    return reply({
      error: safe
        ? message
        : "Unable to complete this action. Check access and record details.",
    });
  }
});
