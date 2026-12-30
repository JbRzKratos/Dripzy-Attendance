import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { database, owner } from "../scripts/db.ts";
import { localGateway } from "../scripts/localGateway.ts";
import { gateway, watermark } from "../gateway/core.ts";
import sharp from "sharp";
const config = {
  name: "DRIPZY",
  branch: "Synthetic",
  address: "QA",
  headcount: 6,
  opens: "14:00",
  closes: "22:00",
  wifi: "DRIPZY",
  shift: "Day",
  starts: "14:00",
  ends: "22:00",
  break: 15,
  grace: 10,
  cutoff: 30,
  minimum: 2,
};
const day = "2025-01-01",
  until = "2025-01-12";
test("branch and attendance scenarios", async (t) => {
  const state = await database();
  const { call, db } = state;
  t.after(() => db.close());
  const snapshot = (uid = owner) => call("snapshot", { day, until }, uid);
  await t.test("empty, invalid or duplicate setup rolls back", async () => {
    for (const p of [
      {},
      { ...config, headcount: 0 },
      { ...config, wifi: "  " },
      { ...config, break: 480 },
      { ...config, starts: "22:00" },
    ]) {
      await assert.rejects(call("setup", p));
      assert.deepEqual(await snapshot(), { setup: true });
    }
    await call("setup", config);
    await assert.rejects(call("setup", config));
    assert.equal((await snapshot()).shifts.length, 1);
  });
  const init = await snapshot(),
    shiftId = init.shifts[0].id,
    gid = init.gateway.id;
  const payload = {
    name: "Sample A",
    phone: "0000",
    shiftId,
    day,
    position: "Kitchen",
  };
  const { employee } = await call("employee", payload);
  const other = (await call("employee", { ...payload, name: "Sample B" }))
    .employee;
  await t.test(
    "reject full ID and reject invalid working and salary inputs",
    async () => {
      await assert.rejects(
        call("employee", { ...payload, last_four: "123456789012" }),
      );
      await assert.rejects(call("employee", { ...payload, name: " " }));
      await assert.rejects(
        call("salary", {
          employee,
          day,
          basis: "Daily",
          base: -100,
          allowance: 0,
        }),
      );
      await assert.rejects(
        call("shift", { ...config, shift: "No break", break: -1 }),
      );
      await assert.rejects(
        call("assign", { employee, shiftId, day: until, until: day }),
      );
      await assert.rejects(call("snapshot", { day, until: "2026-02-01" }));
      assert.equal((await snapshot()).employees.length, 2);
    },
  );
  const manager = crypto.randomUUID();
  await t.test(
    "grant, modify, revoke manager, deny cross-branch operations",
    async () => {
      await call("link", {
        uid: manager,
        role: "manager",
        permissions: ["assign"],
      });
      await call("assign", { employee, shiftId, day, until }, manager);
      await assert.rejects(call("gateway", { enabled: true }, manager));
      await assert.rejects(
        call("link", { uid: crypto.randomUUID(), role: "manager" }, manager),
      );
      await call("manager", {
        uid: manager,
        enabled: true,
        permissions: ["correct"],
      });
      await assert.rejects(
        call("assign", { employee, shiftId, day, until }, manager),
      );
      await call("manager", { uid: manager, enabled: false, permissions: [] });
      await assert.rejects(snapshot(manager));
      const second = crypto.randomUUID();
      await db.query(
        "insert into workforce.members(uid,role) values($1,'owner')",
        [second],
      );
      await call("setup", { ...config, branch: "Other" }, second);
      await assert.rejects(
        call(
          "correct",
          { employee, day, status: "Absent", reason: "Test" },
          second,
        ),
      );
      await assert.rejects(call("assign", { employee, shiftId, day }, second));
      assert.equal((await snapshot(second)).employees.length, 0);
    },
  );
  await call("assign", { employee: other, shiftId, day, until });
  const row = async (when: string, who = employee) =>
    (await snapshot()).days.find(
      (x: any) => x.employee === who && x.day === when,
    );
  const stamp = (when: string, time: string) => when + "T" + time + ":00+05:30";
  async function event(when: string, kind: string, time: string) {
    const id = crypto.randomUUID();
    await db.query(
      "insert into workforce.events values($1,$2,$3,$4,$5,'Test fixture')",
      [id, employee, when, kind, stamp(when, time)],
    );
    return id;
  }
  await t.test("late grace boundary and exact break minutes", async () => {
    await event(day, "In", "14:10");
    await event(day, "Out", "22:00");
    assert.equal((await row(day)).status, "Present");
    assert.equal((await row(day)).minutes, 455);
    const d = "2025-01-02";
    await event(d, "In", "14:11");
    await event(d, "Out", "22:00");
    assert.equal((await row(d)).status, "Late");
  });
  await t.test(
    "missing check out, early checkout, no silent absence",
    async () => {
      const d = "2025-01-03";
      await event(d, "In", "14:00");
      assert.equal((await row(d)).status, "Missing check out");
      const early = "2025-01-04";
      await event(early, "In", "14:00");
      await event(early, "Out", "21:59");
      assert.equal((await row(early)).status, "Early checkout");
      await assert.rejects(call("assign", { employee, day: d, shiftId }));
    },
  );
  await t.test(
    "manual correction needs reason, keeps original evidence and audit",
    async () => {
      const r = await row(day);
      const p = {
        employee,
        day,
        status: "Manual",
        arrival: r.starts,
        departure: r.ends,
      };
      await assert.rejects(call("correct", { ...p, reason: " " }));
      await assert.rejects(
        call("correct", {
          ...p,
          reason: "Wrong order",
          departure: r.starts,
          arrival: r.ends,
        }),
      );
      await call("correct", { ...p, reason: "Supervisor verified" });
      const changed = await row(day);
      assert.equal(changed.in_photo, r.in_photo);
      assert.equal(Date.parse(changed.arrival), Date.parse(r.starts));
      assert.equal(
        (await snapshot()).audit[0].detail.reason,
        "Supervisor verified",
      );
    },
  );
  const req = async (kind: string, d: string) =>
    (await call("request", { kind, employee, day: d, reason: "QA" })).id;
  await t.test(
    "simultaneous leave decisions commit exactly once, no cross-employee spill",
    async () => {
      const d = "2025-01-05",
        id = await req("Week off", d);
      const result = await Promise.allSettled(
        [1, 2].map(() => call("decide", { id, status: "Approved" })),
      );
      assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal((await row(d)).status, "Week off");
      assert.equal((await row(d, other)).status, "Provisional absence");
      const overlap = await req("Planned leave", d);
      await assert.rejects(
        call("decide", {
          id: overlap,
          status: "Approved",
          treatment: "Paid leave",
        }),
      );
      await call("decide", { id: overlap, status: "Rejected" });
      await assert.rejects(
        call("correct", { employee, day: d, status: "Absent", reason: "Test" }),
      );
    },
  );
  await t.test(
    "planned leave reschedule, rejection, failed verification and resolution",
    async () => {
      const d = "2025-01-06",
        id = await req("Planned leave", d);
      await call("decide", {
        id,
        status: "Approved",
        treatment: "Paid leave",
        day: "2025-01-07",
        until: "2025-01-08",
      });
      assert.equal((await row(d)).status, "Provisional absence");
      assert.equal((await row("2025-01-08")).status, "Paid leave");
      const review = await req("Verification", d);
      assert.equal((await row(d)).status, "Pending verification");
      await assert.rejects(call("decide", { id: review, status: "Approved" }));
      await call("correct", {
        employee,
        day: d,
        arrival: stamp(d, "14:00"),
        departure: stamp(d, "22:00"),
        status: "Manual",
        reason: "Checked",
      });
      await call("decide", { id: review, status: "Approved" });
      assert.equal((await row(d)).status, "Manual");
    },
  );
  await t.test(
    "swap approval, mandatory reason and protected completed attendance",
    async () => {
      await call("shift", {
        ...config,
        shift: "Second",
        starts: "15:00",
        ends: "23:00",
      });
      const sid = (await snapshot()).shifts[1].id;
      const d = "2025-01-09";
      await assert.rejects(
        call("request", { employee, day: d, kind: "Swap", reason: " " }),
      );
      await call("decide", {
        id: await req("Swap", d),
        status: "Approved",
        shiftId: sid,
      });
      assert.equal((await row(d)).shift, sid);
      await assert.rejects(
        call("decide", {
          id: await req("Swap", day),
          status: "Approved",
          shiftId: sid,
        }),
      );
    },
  );
  await t.test(
    "advance rejection, repayment cap and duplicate disbursement",
    async () => {
      const p = { employee, day, kind: "Advance", reason: "QA" };
      await assert.rejects(call("request", { ...p, amount: 0 }));
      const first = await call("request", { ...p, amount: 10000 });
      await call("decide", { id: first.id, status: "Rejected" });
      const second = await call("request", { ...p, amount: 20000 });
      await assert.rejects(
        call("decide", {
          id: second.id,
          status: "Approved",
          amount: 10000,
          installment: 20000,
        }),
      );
      await call("decide", {
        id: second.id,
        status: "Approved",
        amount: 15000,
        installment: 5000,
      });
      const advances = (await snapshot()).advances;
      assert.equal(advances.length, 1);
      const ledger = (kind: string, amount?: number) =>
        call("ledger", { kind, amount, id: advances[0].id, reason: "QA", day });
      await assert.rejects(ledger("Repayment", 1));
      await ledger("Disbursed");
      await assert.rejects(ledger("Disbursed"));
      await assert.rejects(ledger("Repayment", 16000));
      await ledger("Repayment", 4000);
      assert.equal((await snapshot()).advances[0].outstanding, 11000);
    },
  );
  await t.test(
    "expiry, session device checks, invalid login throttling and no passwords in audit",
    async () => {
      await call("gateway", { enabled: true });
      const { admin, backend } = localGateway(state);
      const code = init.branch ? (await snapshot()).employees[0].code : "";
      const secret = crypto.randomUUID();
      const ip = "192.168.1.4",
        device = crypto.randomUUID();
      const work = gateway(backend, gid, config.wifi);
      const login = (activation: string) =>
        work(
          { op: "login", device, p: { code, password: secret, activation } },
          ip,
        );
      const old = await admin("invite", { code });
      await db.exec(
        "update workforce.credentials set expires=now()-interval '1 hour'",
      );
      await assert.rejects(login(old.activation));
      const current = await admin("invite", { code });
      const { token } = await login(current.activation);
      const real = Date.now;
      try {
        Date.now = () => real() + 31 * 24 * 60 * 60000;
        await assert.rejects(
          work({ op: "snapshot", device, token }, ip),
          /expired/,
        );
      } finally {
        Date.now = real;
      }
      for (let i = 0; i < 6; i++) await assert.rejects(login("wrong"));
      await assert.rejects(login("wrong"), /Slow down/);
      const audit = JSON.stringify((await snapshot()).audit);
      for (const s of [secret, old.activation, current.activation])
        assert.ok(!audit.includes(s));
    },
  );
  await t.test(
    "restore database dump into isolated PostgreSQL and compare financial, evidence and audit rows",
    async () => {
      const image = await db.dumpDataDir();
      const restore = new PGlite({ loadDataDir: image });
      try {
        for (const table of [
          "employees",
          "audit",
          "events",
          "corrections",
          "ledger",
          "time_off",
          "requests",
        ]) {
          const query = "select * from workforce." + table + " order by 1,2";
          assert.deepEqual(
            (await restore.query(query)).rows,
            (await db.query(query)).rows,
          );
        }
      } finally {
        await restore.close();
      }
    },
  );
});
test("reject tiny, non-JPEG, malformed and oversized photo uploads", async () => {
  const pixel = sharp({
    create: { width: 32, height: 32, channels: 3, background: "red" },
  });
  for (const data of [
    (await pixel.jpeg().toBuffer()).toString("base64"),
    (await pixel.png().toBuffer()).toString("base64"),
    "abc",
    "a".repeat(800001),
  ])
    await assert.rejects(watermark(data, {}));
});
