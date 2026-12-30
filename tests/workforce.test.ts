import { test } from "node:test";
import assert from "node:assert/strict";
import { database, owner } from "../scripts/db.ts";
const config = {
  name: "DRIPZY",
  branch: "Test",
  address: "Lab",
  headcount: 6,
  opens: "14:00",
  closes: "22:00",
  wifi: "Test",
  shift: "Night",
  starts: "22:00",
  ends: "06:00",
  break: 30,
  grace: 5,
  cutoff: 60,
  minimum: 2,
};
const settings = {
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
  full: 400,
  halfMin: 180,
  weekly: 48,
  rest: 10,
  early: "Review",
  overnight: "Start date",
  advances: "Scheduled",
  limit: 50,
  allowance: "Per cycle",
  bonus: "Manual",
  rounding: "Paise",
  statutory: "Test",
  leave: "Test",
  holidays: "Test",
  review: "Confirmed",
};
test("workforce transactions and boundaries", async (t) => {
  const { call, db } = await database();
  t.after(() => db.close());
  const day = "2024-02-01",
    until = "2024-02-29";
  assert.deepEqual(await call("snapshot"), { setup: true });
  await call("setup", config);
  const snap = () => call("snapshot", { day, until });
  const init = await snap();
  const shiftId = init.shifts[0].id;
  const add = async (name: string) =>
    (
      await call("employee", {
        name,
        phone: "123",
        position: "Test",
        day,
        shiftId,
      })
    ).employee;
  const employee = await add("First");
  const uid = crypto.randomUUID(),
    gateway = init.gateway.id;
  await t.test("roles, unauthorized networks and isolation", async () => {
    await call("link", { uid, employee, role: "staff" });
    await assert.rejects(call("snapshot", {}, uid), /network/);
    await assert.rejects(call("snapshot", {}, uid, gateway), /network/);
    await call("gateway", { enabled: true });
    await assert.rejects(
      call("snapshot", {}, uid, crypto.randomUUID()),
      /network/,
    );
    await assert.rejects(call("salary", {}, uid, gateway), /denied/);
    await assert.rejects(call("snapshot", {}, owner, gateway), /Staff only/);
    const manager = crypto.randomUUID();
    await call("link", {
      uid: manager,
      role: "manager",
      permissions: ["assign"],
    });
    await assert.rejects(call("correct", {}, manager), /denied/);
    await call("salary", {
      day,
      employee,
      basis: "Monthly",
      base: 2900000,
      allowance: 0,
    });
    assert.equal(
      (await call("snapshot", {}, manager)).employees[0].salary,
      null,
    );
    const nonce = crypto.randomUUID();
    for (const expected of [true, false])
      assert.equal(
        (
          await db.query<{ ok: boolean }>(
            "select public.consume_nonce($1,$2) ok",
            [gateway, nonce],
          )
        ).rows[0].ok,
        expected,
      );
  });
  await t.test(
    "leap month, overnight shift, provisional absence and incomplete policy",
    async () => {
      await call("assign", { day, until, shiftId, employee });
      const days = (await snap()).days;
      assert.equal(days.length, 29);
      assert.equal(
        Date.parse(days[0].ends) - Date.parse(days[0].starts),
        8 * 3600000,
      );
      assert.equal(days[0].status, "Provisional absence");
      await assert.rejects(call("estimate", { day }), /Missing policy/);
      await call("policy", { day, settings });
      await assert.rejects(call("estimate", { day }), /review attendance/);
    },
  );
  const req = async (kind: string, date: string, amount?: number) =>
    (
      await call("request", {
        kind,
        day: date,
        amount,
        employee,
        reason: "Test",
      })
    ).id;
  await t.test(
    "time off, manual corrections and disbursed advances",
    async () => {
      for (const [kind, date] of [
        ["Week off", day],
        ["Unplanned leave", "2024-02-02"],
      ]) {
        const id = await req(kind, date);
        await call("decide", {
          id,
          status: "Approved",
          treatment: "Unpaid leave",
        });
        await assert.rejects(call("decide", { id, status: "Approved" }));
      }
      for (const row of (await snap()).days.slice(2))
        await call("correct", {
          employee,
          day: row.day,
          status: "Manual",
          arrival: row.starts,
          departure: row.ends,
          reason: "Verified",
        });
      for (const amount of [40000, 20000, 10000]) {
        const id = await req("Advance", day, amount);
        await call("decide", {
          id,
          status: "Approved",
          amount,
          installment: 10000,
        });
        if (amount !== 10000) {
          const advance = (await snap()).advances.find(
            (a: any) => a.request === id,
          );
          await call("ledger", {
            id: advance.id,
            day,
            kind: "Disbursed",
            reason: "Cash",
          });
          await assert.rejects(
            call("ledger", {
              id: advance.id,
              day,
              kind: "Disbursed",
              reason: "Cash",
            }),
          );
        }
      }
    },
  );
  await t.test(
    "calculation, revision, no duplicate deductions, separate payment",
    async () => {
      const inputs = {
        [employee]: { checked: "yes", bonus: 0, statutory: 0, adjustment: 0 },
      };
      const estimate = async () =>
        (await call("estimate", { day, inputs })).period;
      let id = await estimate();
      const pay = (await snap()).payroll[0];
      assert.equal(pay.net, 2780000);
      await call("approve", { id });
      await assert.rejects(call("approve", { id }));
      await assert.rejects(
        call("correct", {
          employee,
          day: until,
          status: "Absent",
          reason: "Test",
        }),
        /locked/,
      );
      assert.equal((await snap()).payroll[0].stage, "Approved");
      await call("revise", { id, reason: "Review" });
      id = await estimate();
      await call("approve", { id });
      await assert.rejects(call("paid", { id }));
      await call("paid", { id, reason: "Bank reference" });
      assert.equal((await snap()).payroll[0].stage, "Paid");
      assert.equal(
        (await snap()).advances.reduce(
          (n: number, a: any) => n + a.outstanding,
          0,
        ),
        40000,
      );
      await assert.rejects(call("paid", { id, reason: "Duplicate" }));
    },
  );
  await t.test(
    "other employees stay private and deactivation blocks access",
    async () => {
      const today = (await snap()).today;
      const second = (
        await call("employee", {
          day: today,
          name: "Other",
          phone: "123",
          position: "Test",
          shiftId,
        })
      ).employee;
      const own = await call("snapshot", { employee: second }, uid, gateway);
      assert.equal(own.employees.length, 1);
      assert.equal(own.employees[0].id, employee);
      await call("status", { employee, day: today, status: "Inactive" });
      await assert.rejects(call("snapshot", {}, uid, gateway), /denied/);
    },
  );
});

test("untrusted database role cannot read payroll or impersonate the owner", async (t) => {
  const { db, call } = await database();
  t.after(() => db.close());
  await db.exec("create role unauthenticated nologin;set role unauthenticated");
  await assert.rejects(
    db.query("select * from workforce.salaries"),
    /permission denied/,
  );
  await assert.rejects(call("snapshot"), /permission denied/);
  await db.exec("reset role");
});
test("join and exit proration, a half day, policy versions and deduction limit", async (t) => {
  const { db, call } = await database();
  t.after(() => db.close());
  const day = "2024-03-01",
    joined = "2024-03-15",
    until = "2024-03-18";
  await call("setup", config);
  const shiftId = (await call("snapshot")).shifts[0].id;
  const { employee } = await call("employee", {
    day: joined,
    shiftId,
    name: "Test",
    position: "Kitchen",
    phone: "123",
  });
  await call("status", { day: until, employee, status: "Resigned" });
  await call("salary", {
    employee,
    day: joined,
    basis: "Monthly",
    base: 3100000,
    allowance: 0,
  });
  await call("policy", { day, settings });
  await call("policy", {
    day: "2024-04-01",
    settings: { ...settings, off: "Unpaid" },
  });
  await call("assign", { employee, day: joined, until, shiftId });
  for (const r of (await call("snapshot", { day, until })).days) {
    await call("correct", {
      employee,
      day: r.day,
      arrival: r.starts,
      departure: r.ends,
      status: r.day === joined ? "Half day" : "Manual",
      reason: "Test",
    });
  }
  const inputs = {
    [employee]: { bonus: 0, adjustment: 0, statutory: 180000, checked: "yes" },
  };
  await assert.rejects(call("estimate", { day, inputs }), /deduction cap/);
  inputs[employee].statutory = 0;
  await call("estimate", { day, inputs });
  const pay = (await call("snapshot")).payroll[0];
  assert.equal(pay.details.days, 31);
  assert.equal(pay.net, 350000);
  assert.equal(pay.details.deduction, 50000);
});

test("daily pay, OT, exact paise and 28, 29, 30, 31 day cycles", async (t) => {
  const { db, call } = await database();
  t.after(() => db.close());
  await call("setup", { ...config, starts: "14:00", ends: "22:00", break: 0 });
  const shiftId = (await call("snapshot")).shifts[0].id;
  const { employee } = await call("employee", {
    shiftId,
    day: "2024-02-01",
    name: "Test",
    position: "Cook",
    phone: "0",
  });
  await call("salary", {
    employee,
    day: "2024-02-01",
    basis: "Daily",
    base: 96000,
    allowance: 101,
  });
  await call("policy", {
    day: "2024-02-01",
    settings: { ...settings, overtime: "Daily", otRate: 150, off: "Unpaid" },
  });
  for (const [day, length] of [
    ["2024-02-01", 29],
    ["2024-03-01", 31],
    ["2024-04-01", 30],
    ["2025-02-01", 28],
  ] as const) {
    const until = day.slice(0, 8) + length;
    await call("assign", { employee, day, until, shiftId });
    const { id } = await call("request", {
      kind: "Week off",
      day,
      employee,
      reason: "QA",
    });
    await call("decide", { id, status: "Approved" });
    for (const [i, r] of (
      await call("snapshot", { day, until })
    ).days.entries()) {
      if (i === 0) continue;
      await call("correct", {
        employee,
        day: r.day,
        status: "Manual",
        arrival: r.starts,
        departure: new Date(
          Date.parse(r.ends) + (i === 1 ? 3600000 : 0),
        ).toISOString(),
        reason: "Fixture",
      });
    }
    const inputs = {
      [employee]: {
        checked: "yes",
        statutory: 199,
        adjustment: 11,
        bonus: 109,
      },
    };
    await call("estimate", { day, inputs });
    const row = (await call("snapshot")).payroll.find(
      (r: any) => r.start === day,
    );
    assert.equal(row.details.days, length);
    assert.equal(row.details.ot, 18000);
    assert.equal(row.details.deduction, 96000);
    assert.equal(row.net, 96000 * (length - 1) + 18000);
  }
});
