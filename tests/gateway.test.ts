import { test } from "node:test";
import assert from "node:assert/strict";
import { database } from "../scripts/db.ts";
import { localGateway } from "../scripts/localGateway.ts";
import { gateway } from "../gateway/core.ts";
import sharp from "sharp";
test("gateway activation, replay, failed storage and attendance", async (t) => {
  const state = await database();
  const { call, db } = state;
  t.after(() => db.close());
  const { backend, admin } = localGateway(state);
  const now = Date.now() + 330 * 60000;
  const iso = (minutes: number) =>
    new Date(now + minutes * 60000).toISOString();
  const start = iso(-55),
    day = start.slice(0, 10);
  await call("setup", {
    name: "DRIPZY",
    branch: "Test",
    address: "Test",
    headcount: 7,
    opens: "14:00",
    closes: "22:00",
    wifi: "DRIPZY",
    shift: "Default",
    starts: start.slice(11, 16),
    ends: iso(200).slice(11, 16),
    break: 0,
    grace: 0,
    cutoff: 60,
    minimum: 1,
  });
  const snap = () => call("snapshot", { day });
  const init = await snap();
  const joined = iso(-1440).slice(0, 10);
  await call("employee", {
    day: joined,
    name: "Synthetic",
    phone: "0",
    position: "Test",
    shiftId: init.shifts[0].id,
  });
  await call("gateway", { enabled: true });
  const code = (await snap()).employees[0].code;
  const { activation } = await admin("invite", { code });
  let failed = true;
  const stored = new Map<string, Buffer>();
  const work = gateway(
    {
      ...backend,
      async store(path, jpeg) {
        if (failed) throw Error("Storage full");
        stored.set(path, jpeg);
      },
    },
    init.gateway.id,
    "DRIPZY",
  );
  const ip = "192.168.1.2",
    device = crypto.randomUUID(),
    password = crypto.randomUUID();
  const login = (activation?: string) =>
    work({ op: "login", device, p: { code, password, activation } }, ip);
  await assert.rejects(login("bad"), /credentials/);
  await login(activation);
  await assert.rejects(login(activation), /credentials/);
  const { token } = await login();
  const request = (op: string, p: object = {}) =>
    work({ op, device, token, p }, ip);
  await assert.rejects(
    work({ op: "snapshot", device: crypto.randomUUID(), token }, ip),
    /expired/,
  );
  await assert.rejects(request("correct"), /denied/);
  await assert.rejects(
    request("punch", { ticket: crypto.randomUUID() }),
    /expired/,
  );
  const jpeg = (
    await sharp({
      create: { width: 720, height: 900, channels: 3, background: "#777" },
    })
      .jpeg()
      .toBuffer()
  ).toString("base64");
  const submit = async (kind: string, image = jpeg) => {
    const { ticket } = await request("challenge", { kind });
    return request("punch", { ticket, kind, jpeg: image, day: "2010-01-01" });
  };
  await assert.rejects(submit("In", "invalid!"), /Invalid JPEG/);
  await assert.rejects(submit("In"), /Storage full/);
  assert.equal((await snap()).days[0].arrival, null);
  failed = false;
  await submit("In");
  await assert.rejects(submit("In"), /Next action/);
  await submit("Out");
  await assert.rejects(submit("Out"), /No open scheduled/);
  assert.equal(stored.size, 2);
  const row = (await snap()).days[0];
  assert.ok(row.arrival && row.departure && row.out_photo && row.in_photo);
  assert.equal(row.day, day);
  const photo = await call("photo", { id: row.in_photo });
  const buf = stored.get(photo.path)!;
  assert.notEqual(buf.toString("base64"), jpeg);
  assert.equal((await sharp(buf).metadata()).format, "jpeg");
  await call("gateway", { enabled: false });
  await assert.rejects(request("snapshot"), /network/);
});
