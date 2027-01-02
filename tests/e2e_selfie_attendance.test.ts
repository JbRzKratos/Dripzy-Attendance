import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { database, owner } from "../scripts/db.ts";
import { localGateway } from "../scripts/localGateway.ts";
import { gateway, watermark } from "../gateway/core.ts";

const config = {
  name: "DRIPZY",
  branch: "Dripzy_Kitchen",
  address: "Appaswamy Salai, Tiruvallur, TN",
  headcount: 8,
  opens: "00:00",
  closes: "23:59",
  wifi: "DRIPZY",
  shift: "Full Day QA",
  starts: "00:00",
  ends: "23:59",
  break: 30,
  grace: 15,
  cutoff: 120,
  minimum: 1,
};

test("E2E Staff selfie attendance capture, watermark, upload, anti-spoof & owner evidence view", async (t) => {
  const state = await database();
  const { call, db } = state;
  const { backend, admin } = localGateway(state);
  t.after(() => db.close());

  await call("setup", config);
  const today = (await call("snapshot", { day: "2027-01-01", until: "2027-01-31" }, owner)).today;
  const init = await call("snapshot", { day: today, until: today }, owner);
  const shiftId = init.shifts[0].id;
  await call("gateway", { enabled: true, reason: "E2E enable" });
  const gw = gateway(backend, init.gateway.id, "DRIPZY");

  const { employee: empId } = await call("employee", {
    name: "QA Selfie Staff",
    phone: "9999911111",
    shiftId,
    day: today,
    position: "Barista",
  });
  await call("assign", { employee: empId, shiftId, day: today, until: today });
  const empCode = (await call("snapshot", { day: today, until: today }, owner)).employees[0].code;
  const { activation } = await admin("invite", { code: empCode });

  const device = "device-e2e-selfie-0123456789abcdef";
  const ping = await gw({ op: "ping", device }, "192.168.1.50");
  assert.equal(ping.wifi, "DRIPZY");

  const { token } = await gw(
    { op: "login", device, p: { code: empCode, password: "StaffPassword123", activation } },
    "192.168.1.50",
  );

  // Build realistic portrait camera selfie (720×960 JPEG)
  const selfieBuf = await sharp({
    create: { width: 720, height: 960, channels: 3, background: { r: 165, g: 132, b: 108 } },
  })
    .jpeg({ quality: 86 })
    .toBuffer();
  const selfieB64 = selfieBuf.toString("base64");

  await t.test("watermark overlays DRIPZY stamp, matches JPEG magic bytes & Edge upload regex", async () => {
    const out = await watermark(selfieB64, {
      code: empCode,
      name: "QA Selfie Staff",
      branch: "Dripzy_Kitchen",
      kind: "In",
      time: new Date().toISOString(),
    });
    assert.equal(out[0], 0xff);
    assert.equal(out[1], 0xd8);
    assert.equal(out[2], 0xff);
    assert.ok(out.length > 5000 && out.length < 600000);
    const meta = await sharp(out).metadata();
    assert.equal(meta.format, "jpeg");
    assert.equal(meta.width, 720);
    assert.equal(meta.height, 960);
  });

  await t.test("blocks noisy oversized selfie (>800KB base64), tiny photo & non-JPEG spoof", async () => {
    const tiny = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 100, g: 100, b: 100 } },
    })
      .jpeg()
      .toBuffer();
    await assert.rejects(
      watermark(tiny.toString("base64"), { code: empCode, name: "A", branch: "B", kind: "In", time: new Date().toISOString() }),
      /Invalid JPEG size/,
    );
    await assert.rejects(
      watermark(Buffer.from("not a real jpeg").toString("base64"), { code: empCode, name: "A", branch: "B", kind: "In", time: new Date().toISOString() }),
      /Invalid JPEG|unsupported image format/,
    );
    await assert.rejects(
      watermark("A".repeat(810000), { code: empCode, name: "A", branch: "B", kind: "In", time: new Date().toISOString() }),
      /Invalid JPEG/,
    );
  });

  await t.test("high-entropy noisy 720x960 photo compresses cleanly under 600KB limit", async () => {
    const rawNoise = Buffer.alloc(720 * 960 * 3);
    for (let i = 0; i < rawNoise.length; i++) rawNoise[i] = (i * 1103515245 + 12345) & 0xff;
    const noisyJpg = await sharp(rawNoise, { raw: { width: 720, height: 960, channels: 3 } })
      .jpeg({ quality: 58 })
      .toBuffer();
    assert.ok(noisyJpg.toString("base64").length < 800000, `noisy base64 too big: ${noisyJpg.toString("base64").length}`);
    const out = await watermark(noisyJpg.toString("base64"), {
      code: empCode,
      name: "QA Selfie Staff",
      branch: "Dripzy_Kitchen",
      kind: "In",
      time: new Date().toISOString(),
    });
    assert.ok(out.length < 600000, `watermarked output too large: ${out.length}`);
  });

  await t.test("full Check In -> Owner Photo View -> Duplicate Blocked -> Check Out", async () => {
    // Challenge In
    const chIn = await gw({ op: "challenge", device, token, p: { kind: "In" } }, "192.168.1.50");
    assert.ok(chIn.ticket && (chIn.challenge === "Smile" || chIn.challenge === "Turn"));

    // Wrong kind blocked
    await assert.rejects(
      gw({ op: "punch", device, token, p: { ticket: chIn.ticket, kind: "Out", jpeg: selfieB64 } }, "192.168.1.50"),
      /Challenge expired/,
    );

    // Real Check In
    const chIn2 = await gw({ op: "challenge", device, token, p: { kind: "In" } }, "192.168.1.50");
    await gw({ op: "punch", device, token, p: { ticket: chIn2.ticket, kind: "In", jpeg: selfieB64 } }, "192.168.1.50");

    // Duplicate Check In must be blocked
    await assert.rejects(
      gw({ op: "challenge", device, token, p: { kind: "In" } }, "192.168.1.50"),
      /Next action is check Out/,
    );

    // Owner sees photo ID and fetches watermarked JPEG data URL
    const snapIn = await call("snapshot", { day: today, until: today }, owner);
    const dayRow = snapIn.days[0];
    assert.ok(dayRow.in_photo, "Expected in_photo event ID");
    const photoView = await admin("photo", { id: dayRow.in_photo });
    assert.ok(String(photoView.url).startsWith("data:image/jpeg;base64,"));

    // Real Check Out (wait 10ms so occurred >= arrival)
    await new Promise((r) => setTimeout(r, 15));
    const chOut = await gw({ op: "challenge", device, token, p: { kind: "Out" } }, "192.168.1.50");
    await gw({ op: "punch", device, token, p: { ticket: chOut.ticket, kind: "Out", jpeg: selfieB64 } }, "192.168.1.50");

    const snapOut = await call("snapshot", { day: today, until: today }, owner);
    assert.ok(snapOut.days[0].out_photo, "Expected out_photo event ID");
    const outPhotoView = await admin("photo", { id: snapOut.days[0].out_photo });
    assert.ok(String(outPhotoView.url).startsWith("data:image/jpeg;base64,"));
  });

  await t.test("deactivated staff or foreign device token cannot punch", async () => {
    const fakeDevice = "foreign-device-token-9999999999999";
    await assert.rejects(
      gw({ op: "challenge", device: fakeDevice, token, p: { kind: "In" } }, "192.168.1.50"),
      /Session expired/,
    );
    await call("status", { employee: empId, status: "Inactive", day: today, reason: "Left" });
    await assert.rejects(
      gw({ op: "snapshot", device, token, p: { day: today, until: today } }, "192.168.1.50"),
      /Staff network or account unavailable|Access denied/,
    );
  });
});
