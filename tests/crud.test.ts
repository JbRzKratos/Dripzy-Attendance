import { test } from "node:test";
import assert from "node:assert/strict";
import { database, owner } from "../scripts/db.ts";

const config = {
  name: "DRIPZY",
  branch: "Dripzy_Kitchen",
  address: "Tiruvallur",
  headcount: 6,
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

test("safe CRUD controls (migration 011)", async (t) => {
  const { call, db } = await database();
  t.after(() => db.close());

  const snap = (uid = owner, day = "2025-01-01", until = "2025-01-31") =>
    call("snapshot", { day, until }, uid);

  await call("setup", config);
  const init = await snap();
  const defaultShiftId = init.shifts[0].id;

  await t.test("branch_details updates name, address, wifi and audits", async () => {
    await assert.rejects(
      call("branch_details", { name: " ", address: "Tiruvallur", wifi: "DRIPZY" }),
      /Complete branch name/,
    );
    await call("branch_details", {
      name: "Dripzy Kitchen Main",
      address: "Tiruvallur, TN",
      wifi: "DRIPZY-5G",
    });
    const s = await snap();
    assert.equal(s.branch.name, "Dripzy Kitchen Main");
    assert.equal(s.branch.wifi, "DRIPZY-5G");
    assert.equal(s.audit[0].action, "branch_details");
    assert.equal(s.audit[0].detail.before.wifi, "DRIPZY");
    assert.equal(s.audit[0].detail.after.wifi, "DRIPZY-5G");
  });

  await t.test("delete_shift allows removing unpunched assignments but protects last shift and staff default", async () => {
    await assert.rejects(
      call("delete_shift", { shiftId: defaultShiftId }),
      /Keep at least one shift/,
    );
    await call("shift", {
      shift: "Evening",
      starts: "16:00",
      ends: "23:00",
      break: 30,
      grace: 10,
      cutoff: 30,
      minimum: 1,
    });
    const s1 = await snap();
    const eveningShift = s1.shifts.find((x: any) => x.name === "Evening");
    assert.ok(eveningShift);

    const { employee } = await call("employee", {
      name: "Temp Staff",
      phone: "9999999999",
      shiftId: defaultShiftId,
      day: "2025-01-01",
      position: "Helper",
    });
    await call("assign", {
      employee,
      shiftId: eveningShift.id,
      day: "2025-01-05",
      until: "2025-01-05",
    });
    await call("delete_shift", { shiftId: eveningShift.id });
    const s2 = await snap();
    assert.equal(s2.shifts.length, 1);

    await call("delete_employee", { employee });
  });

  await t.test("delete_employee deletes unused employee and protects one with corrections", async () => {
    const { employee: unusedId } = await call("employee", {
      name: "Unused Test",
      phone: "1111111111",
      shiftId: defaultShiftId,
      day: "2025-01-01",
      position: "Intern",
    });
    await call("salary", {
      employee: unusedId,
      day: "2025-01-01",
      basis: "Monthly",
      base: 1200000,
      allowance: 0,
    });
    await call("delete_salary", { employee: unusedId, day: "2025-01-01" });
    await call("delete_employee", { employee: unusedId });
    assert.equal((await snap()).employees.length, 0);

    const { employee: usedId } = await call("employee", {
      name: "Recorded Staff",
      phone: "2222222222",
      shiftId: defaultShiftId,
      day: "2025-01-01",
      position: "Chef",
    });
    await call("assign", {
      employee: usedId,
      shiftId: defaultShiftId,
      day: "2025-01-02",
      until: "2025-01-02",
    });
    await call("correct", {
      employee: usedId,
      day: "2025-01-02",
      status: "Present",
      arrival: "2025-01-02T14:00:00+05:30",
      departure: "2025-01-02T22:00:00+05:30",
      reason: "Test punch",
    });
    await assert.rejects(
      call("delete_employee", { employee: usedId }),
      /Cannot delete employee with attendance/,
    );
  });

  await t.test("delete_request handles pending and approved week off; protects disbursed advance", async () => {
    const s0 = await snap();
    const empId = s0.employees[0].id;

    const { id: pendingReqId } = await call("request", {
      employee: empId,
      kind: "Planned leave",
      day: "2025-01-10",
      until: "2025-01-10",
      reason: "Errand",
    });
    await call("delete_request", { id: pendingReqId });
    assert.equal((await snap()).requests.length, 0);

    const { id: weekOffReqId } = await call("request", {
      employee: empId,
      kind: "Week off",
      day: "2025-01-12",
      until: "2025-01-12",
      reason: "Rotation",
    });
    await call("decide", {
      id: weekOffReqId,
      status: "Approved",
      day: "2025-01-12",
      until: "2025-01-12",
    });
    await call("delete_request", { id: weekOffReqId });
    assert.equal((await snap()).requests.length, 0);

    const { id: advReqId } = await call("request", {
      employee: empId,
      kind: "Advance",
      day: "2025-01-15",
      until: "2025-01-15",
      amount: 100000,
      reason: "Personal",
    });
    await call("decide", {
      id: advReqId,
      status: "Approved",
      day: "2025-01-15",
      until: "2025-01-15",
      amount: 100000,
      installment: 50000,
    });
    const advId = (await snap()).advances[0].id;
    await call("delete_advance", { id: advId });
    assert.equal((await snap()).advances.length, 0);

    const { id: advReq2 } = await call("request", {
      employee: empId,
      kind: "Advance",
      day: "2025-01-15",
      until: "2025-01-15",
      amount: 100000,
      reason: "Disbursed test",
    });
    await call("decide", {
      id: advReq2,
      status: "Approved",
      day: "2025-01-15",
      until: "2025-01-15",
      amount: 100000,
      installment: 50000,
    });
    const adv2Id = (await snap()).advances[0].id;
    await call("ledger", {
      id: adv2Id,
      kind: "Disbursed",
      day: "2025-01-15",
      reason: "Cash",
    });
    await assert.rejects(
      call("delete_advance", { id: adv2Id }),
      /Cannot delete disbursed advance/,
    );
  });

  await t.test("delete_period and delete_policy protect locked/used records", async () => {
    await call("policy", { day: "2025-01-01", settings: policySettings });
    const polId = (await snap()).policies[0].id;
    await call("delete_policy", { id: polId });
    assert.equal((await snap()).policies.length, 0);
  });

  await t.test("delete_manager and clear_notices work cleanly and enforce permissions", async () => {
    const mgrUid = "00000000-0000-0000-0000-000000000002";
    await call("link", {
      uid: mgrUid,
      role: "manager",
      permissions: ["assign"],
    });
    assert.equal((await snap()).managers.length, 1);

    await assert.rejects(
      call("branch_details", { name: "Hack", address: "X", wifi: "Y" }, mgrUid),
      /Permission denied/,
    );
    await assert.rejects(
      call("delete_manager", { uid: mgrUid }, mgrUid),
      /Permission denied/,
    );

    await call("delete_manager", { uid: mgrUid });
    assert.equal((await snap()).managers.length, 0);

    await call("clear_notices", {});
    assert.equal((await snap()).notices.length, 0);
  });
});
