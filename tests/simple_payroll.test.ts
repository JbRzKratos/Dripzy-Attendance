import { test } from "node:test";
import assert from "node:assert/strict";
import { database, owner } from "../scripts/db.ts";
import { localGateway } from "../scripts/localGateway.ts";
import { gateway } from "../gateway/core.ts";

function buildSimplePolicySettings(v: { divisor: string; off: string; overtime: string; otRate?: number; rounding: string }) {
  const overtime = v.overtime === "Daily" ? "Daily" : "None";
  const divisor = v.divisor === "Fixed" ? "Fixed" : "Calendar";
  return {
    cycle: 1,
    credit: 1,
    divisor,
    ...(divisor === "Fixed" ? { fixed: 30 } : {}),
    proration: "Calendar",
    off: v.off === "Unpaid" ? "Unpaid" : "Paid",
    paid: "Paid",
    unpaid: "Unpaid",
    absence: "One day",
    half: "Half day",
    hours: 480,
    full: 420,
    halfMin: 240,
    weekly: 48,
    rest: 10,
    early: "Review",
    overnight: "Start date",
    overtime,
    otRate: overtime === "Daily" ? Math.max(1, Number(v.otRate || 100)) : 0,
    advances: "Scheduled",
    limit: 100,
    allowance: "Per cycle",
    bonus: "Manual",
    rounding: v.rounding === "Paise" ? "Paise" : "Rupee",
    statutory: "None",
    holidays: "None",
    leave: "Manual",
    review: "Confirmed",
  };
}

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

test("simple cafe payroll policy, quick_payroll, manual override & approve push", async (t) => {
  const state = await database();
  const { call, db } = state;
  const { backend, admin } = localGateway(state);
  t.after(() => db.close());

  await call("setup", config);
  const init = await call("snapshot", { day: "2026-12-01", until: "2026-12-31" }, owner);
  const shiftId = init.shifts[0].id;
  await call("gateway", { enabled: true, reason: "Enable QA" });
  const gw = gateway(backend, init.gateway.id, "DRIPZY");

  await t.test("refuses quick_payroll before simple policy is saved", async () => {
    await assert.rejects(
      call("quick_payroll", { day: "2026-12-01" }),
      /Save your simple payroll policy/,
    );
  });

  // Save simple cafe policy (Calendar days, Paid rotational week off, No OT, Rupee rounding)
  const settings = buildSimplePolicySettings({
    divisor: "Fixed",
    off: "Paid",
    overtime: "None",
    rounding: "Rupee",
  });
  await call("policy", { day: "2026-12-01", settings });

  const { employee: empId } = await call("employee", {
    name: "Arun Kumar",
    phone: "9999900001",
    shiftId,
    day: "2026-12-01",
    position: "Kitchen Lead",
  });
  await call("salary", {
    employee: empId,
    day: "2026-12-01",
    basis: "Monthly",
    base: 1800000, // ₹18,000 / month -> ₹600 / day on Fixed 30 days
    allowance: 0,
  });
  // Second employee with NO salary set yet should be skipped cleanly, never crashing payroll.
  await call("employee", {
    name: "New Joiner",
    phone: "9999900002",
    shiftId,
    day: "2026-12-01",
    position: "Trainee",
  });

  const empCode = (await call("snapshot", { day: "2026-12-01", until: "2026-12-31" }, owner))
    .employees.find((e: any) => e.id === empId).code;
  const { activation } = await admin("invite", { code: empCode });
  const device = "device-token-simple-payroll-qa-1234";
  const { token: staffToken } = await gw(
    { op: "login", device, p: { code: empCode, password: "StaffPassword123", activation } },
    "192.168.1.40",
  );

  let periodId = "";

  await t.test("quick_payroll handles incomplete days, paid week off & unpaid leave cleanly", async () => {
    await call("assign", { employee: empId, shiftId, day: "2026-12-01", until: "2026-12-31" });
    // 1 paid week off
    const { id: wo } = await call("request", {
      employee: empId, kind: "Week off", day: "2026-12-05", until: "2026-12-05", reason: "Rotation",
    });
    await call("decide", { id: wo, status: "Approved", day: "2026-12-05", until: "2026-12-05" });
    // 1 unpaid leave (deducts ₹600 on Fixed 30-day divisor)
    const { id: ul } = await call("request", {
      employee: empId, kind: "Planned leave", day: "2026-12-10", until: "2026-12-10", reason: "Personal",
    });
    await call("decide", { id: ul, status: "Approved", day: "2026-12-10", until: "2026-12-10", treatment: "Unpaid leave" });

    // Intentionally leave other days unrecorded -> must STILL succeed with needsReview: true!
    const res = await call("quick_payroll", { day: "2026-12-01" });
    assert.ok(res.period);
    assert.equal(res.employees, 1);
    assert.equal(res.skipped.length, 1);
    assert.equal(res.skipped[0].name, "New Joiner");
    periodId = res.period;

    const snap = await call("snapshot", { day: "2026-12-01", until: "2026-12-31" }, owner);
    const calc = snap.payroll[0];
    assert.equal(calc.stage, "Draft");
    assert.equal(calc.details.position, "Kitchen Lead");
    assert.equal(calc.details.offs, 1);
    assert.equal(calc.details.unpaid, 1);
    assert.equal(calc.details.needsReview, true);
    assert.equal(calc.details.gross, 1800000);
    assert.equal(calc.details.deduction, 60000); // ₹600 deducted for 1 unpaid leave, ₹0 for paid week off!
    assert.equal(calc.net, 1740000); // ₹17,400

    // Draft MUST stay hidden from Staff app!
    const staffSnap = await gw(
      { op: "snapshot", device, token: staffToken, p: { day: "2026-12-01", until: "2026-12-31" } },
      "192.168.1.40",
    );
    assert.equal(staffSnap.payroll.length, 0);
  });

  await t.test("override_calculation lets owner manually edit every field & audits change", async () => {
    await assert.rejects(
      call("override_calculation", { period: periodId, employee: empId, bonus: 100000, reason: "  " }),
      /Enter a short reason/,
    );
    await assert.rejects(
      call("override_calculation", { period: periodId, employee: empId, gross: 10000, deduction: 50000, reason: "Too high" }),
      /Net salary cannot be negative/,
    );

    const out = await call("override_calculation", {
      period: periodId,
      employee: empId,
      position: "Senior Chef",
      days: 31,
      scheduled: 27,
      present: 25,
      offs: 4,
      paid: 1,
      unpaid: 1,
      absent: 0,
      contract: 1800000,
      gross: 1800000,
      allowance: 50000,
      ot: 20000,
      bonus: 100000,
      deduction: 60000,
      advance: 0,
      statutory: 0,
      adjustment: 10000,
      reason: "Added festival bonus & OT",
    });
    assert.equal(out.net, 1900000); // 18000 + 500 + 200 + 1000 - 600 - 100 = ₹19,000

    const snap = await call("snapshot", { day: "2026-12-01", until: "2026-12-31" }, owner);
    const calc = snap.payroll[0];
    assert.equal(calc.details.position, "Senior Chef");
    assert.equal(calc.details.present, 25);
    assert.equal(calc.details.offs, 4);
    assert.equal(calc.details.manualOverride, true);
    assert.equal(calc.details.needsReview, false);
    assert.equal(calc.net, 1900000);
    assert.equal(snap.audit[0].action, "override_calculation");
  });

  await t.test("Payroll OK (approve) locks editing & pushes payslip + notification to Staff app", async () => {
    await call("approve", { id: periodId, reason: "Payroll OK" });

    // Editing approved payslip must be strictly blocked!
    await assert.rejects(
      call("override_calculation", { period: periodId, employee: empId, bonus: 0, reason: "Hack" }),
      /Only draft payslips can be edited/,
    );

    const staffSnap = await gw(
      { op: "snapshot", device, token: staffToken, p: { day: "2026-12-01", until: "2026-12-31" } },
      "192.168.1.40",
    );
    assert.equal(staffSnap.payroll.length, 1);
    assert.equal(staffSnap.payroll[0].stage, "Approved");
    assert.equal(staffSnap.payroll[0].net, 1900000);
    assert.equal(staffSnap.payroll[0].details.position, "Senior Chef");
    assert.ok(
      staffSnap.notices.some((n: any) => String(n.body).includes("19,000.00") && String(n.body).includes("PDF")),
      "Expected formatted Net Pay notification for staff",
    );
  });
});
