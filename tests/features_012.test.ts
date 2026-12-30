import { test } from "node:test";
import assert from "node:assert/strict";
import { database, owner } from "../scripts/db.ts";
import { localGateway } from "../scripts/localGateway.ts";
import { gateway } from "../gateway/core.ts";

const config = {
  name: "DRIPZY",
  branch: "Dripzy_Kitchen",
  address: "Appaswamy Salai, Tiruvallur",
  headcount: 8,
  opens: "14:00",
  closes: "22:00",
  wifi: "DRIPZY",
  shift: "Afternoon",
  starts: "14:00",
  ends: "22:00",
  break: 30,
  grace: 10,
  cutoff: 30,
  minimum: 2,
};

const policySettings = {
  cycle: 1,
  credit: 5,
  divisor: "Calendar",
  proration: "Calendar",
  off: "Paid",
  paid: "Paid",
  unpaid: "Unpaid",
  absence: "One day",
  half: "Half day",
  overtime: "None",
  otRate: 0,
  hours: 480,
  full: 420,
  halfMin: 240,
  weekly: 48,
  rest: 10,
  early: "Review",
  overnight: "Start date",
  advances: "Scheduled",
  limit: 50,
  allowance: "Per cycle",
  bonus: "Manual",
  rounding: "Rupee",
  statutory: "None",
  holidays: "None",
  leave: "Manual",
  review: "Confirmed",
};

test("migration 012 complete features & security guards", async (t) => {
  const state = await database();
  const { call, db } = state;
  const { backend, admin } = localGateway(state);
  t.after(() => db.close());

  await call("setup", config);
  const init = await call("snapshot", { day: "2026-11-01", until: "2026-11-30" }, owner);
  const shiftId = init.shifts[0].id;
  const gid = init.gateway.id;
  await call("gateway", { enabled: true, reason: "E2E enable" });
  const gw = gateway(backend, gid, "DRIPZY");

  const { employee: empId } = await call("employee", {
    name: "Arun Kumar",
    phone: "9999900001",
    shiftId,
    day: "2026-11-01",
    position: "Kitchen Lead",
  });
  await call("salary", {
    employee: empId,
    day: "2026-11-01",
    basis: "Monthly",
    base: 1800000,
    allowance: 0,
  });
  const empCode = (await call("snapshot", { day: "2026-11-01", until: "2026-11-30" }, owner)).employees[0].code;
  const { activation } = await admin("invite", { code: empCode });

  const device = "device-token-1234567890-abcdef";
  const loginRes = await gw(
    {
      op: "login",
      device,
      p: { code: empCode, password: "InitialPassword123", activation },
    },
    "192.168.1.50",
  );
  let staffToken = loginRes.token;

  await t.test("#2 staff cancels own pending request only", async () => {
    const req = await gw(
      {
        op: "request",
        device,
        token: staffToken,
        p: { day: "2026-12-20", until: "2026-12-20", kind: "Planned leave", reason: "Mistake" },
      },
      "192.168.1.50",
    );
    await gw(
      { op: "cancel_request", device, token: staffToken, p: { id: req.id } },
      "192.168.1.50",
    );
    const snap = await call("snapshot", { day: "2026-12-01", until: "2026-12-31" }, owner);
    assert.equal(snap.requests.length, 0);

    const req2 = await gw(
      {
        op: "request",
        device,
        token: staffToken,
        p: { day: "2026-12-21", until: "2026-12-21", kind: "Week off", reason: "Keep" },
      },
      "192.168.1.50",
    );
    await call("decide", { id: req2.id, status: "Approved", day: "2026-12-21", until: "2026-12-21" });
    await assert.rejects(
      gw({ op: "cancel_request", device, token: staffToken, p: { id: req2.id } }, "192.168.1.50"),
      /Only pending requests/,
    );
  });

  await t.test("#13 clear_time_off clears approved Week off directly", async () => {
    await call("clear_time_off", { employee: empId, day: "2026-12-21" });
    const snap = await call("snapshot", { day: "2026-12-21", until: "2026-12-21" }, owner);
    assert.equal(snap.requests.length, 0);
  });

  await t.test("#4 staff changes own password via gateway", async () => {
    await assert.rejects(
      gw(
        {
          op: "change_password",
          device,
          token: staffToken,
          p: { code: empCode, currentPassword: "WrongPassword123", newPassword: "NewPassword999" },
        },
        "192.168.1.50",
      ),
      /Current password is incorrect/,
    );
    const rotated = await gw(
      {
        op: "change_password",
        device,
        token: staffToken,
        p: { code: empCode, currentPassword: "InitialPassword123", newPassword: "NewPassword999" },
      },
      "192.168.1.50",
    );
    assert.ok(rotated.ok && rotated.token);
    staffToken = rotated.token;

    await assert.rejects(
      gw(
        { op: "login", device, p: { code: empCode, password: "InitialPassword123" } },
        "192.168.1.50",
      ),
      /Invalid credentials/,
    );
    const relogin = await gw(
      { op: "login", device, p: { code: empCode, password: "NewPassword999" } },
      "192.168.1.50",
    );
    staffToken = relogin.token;
    assert.ok(staffToken);
  });

  await t.test("#12 delete_correction removes mistaken override cleanly", async () => {
    await call("assign", { employee: empId, shiftId, day: "2026-11-01", until: "2026-11-30" });
    await call("correct", {
      employee: empId,
      day: "2026-11-05",
      status: "Absent",
      reason: "Typo",
    });
    await call("delete_correction", { employee: empId, day: "2026-11-05" });
    const d = (await call("snapshot", { day: "2026-11-05", until: "2026-11-05" }, owner)).days[0];
    assert.equal(d.override, null);
  });

  await t.test("#6 Draft payslips are hidden from staff but visible to owner", async () => {
    await call("policy", { day: "2026-11-01", settings: policySettings });
    for (let d = 1; d <= 30; d++) {
      const ds = `2026-11-${String(d).padStart(2, "0")}`;
      await call("correct", {
        employee: empId,
        day: ds,
        status: "Present",
        arrival: `${ds}T14:00:00+05:30`,
        departure: `${ds}T22:00:00+05:30`,
        reason: "QA",
      });
    }
    await call("estimate", {
      day: "2026-11-01",
      inputs: { [empId]: { bonus: 0, statutory: 0, adjustment: 0, checked: "yes" } },
    });
    const ownerSnap = await call("snapshot", { day: "2026-11-01", until: "2026-11-30" }, owner);
    assert.equal(ownerSnap.payroll.length, 1);
    assert.equal(ownerSnap.payroll[0].stage, "Draft");

    const staffSnap = await gw(
      { op: "snapshot", device, token: staffToken, p: { day: "2026-11-01", until: "2026-11-30" } },
      "192.168.1.50",
    );
    assert.equal(staffSnap.payroll.length, 0);
  });

  await t.test("#11 employee document metadata add, view, delete", async () => {
    const added = await call("add_document", {
      employee: empId,
      kind: "ID proof",
      filename: "id-front.jpg",
      mime: "image/jpeg",
      path: `docs/${empId}/00000000-0000-0000-0000-000000000099.jpg`,
      bytes: 1024,
    });
    assert.ok(added.id);
    const snap1 = await call("snapshot", { day: "2026-11-01", until: "2026-11-30" }, owner);
    assert.equal(snap1.documents.length, 1);
    const urlRes = await call("document_url", { id: added.id });
    assert.equal(urlRes.filename, "id-front.jpg");
    await call("delete_document", { id: added.id });
    const snap2 = await call("snapshot", { day: "2026-11-01", until: "2026-11-30" }, owner);
    assert.equal(snap2.documents.length, 0);
  });

  await t.test("push token registration & removal works for staff and owner", async () => {
    const tok = "fcm_test_token_12345678901234567890";
    await gw(
      { op: "register_push_token", device, token: staffToken, p: { token: tok, platform: "android" } },
      "192.168.1.50",
    );
    const rows = (await db.query<{ c: number }>("select count(*)::int as c from workforce.device_tokens")).rows;
    assert.equal(rows[0].c, 1);
    await gw(
      { op: "unregister_push_token", device, token: staffToken, p: { token: tok } },
      "192.168.1.50",
    );
    const rows2 = (await db.query<{ c: number }>("select count(*)::int as c from workforce.device_tokens")).rows;
    assert.equal(rows2[0].c, 0);
  });
});
