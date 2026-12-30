import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { database } from "../scripts/db.ts";
import { setupSQL } from "../scripts/supabase-setup.ts";
const setup = {
  name: "DRIPZY",
  branch: "Dripzy_Kitchen",
  address: "Tiruvallur",
  opens: "14:00",
  closes: "22:00",
  wifi: "DRIPZY",
  shift: "Default",
  starts: "14:00",
  ends: "22:00",
};
test("deferred configuration, admin permissions, seven employees and historical rules", async (t) => {
  const { db, call } = await database();
  t.after(() => db.close());
  await call("setup", setup);
  const snap = await call("snapshot"),
    shiftId = snap.shifts[0].id;
  assert.equal(snap.branch.headcount, null);
  assert.equal(snap.shifts[0].minimum, null);
  const manager = crypto.randomUUID();
  await call("link", { role: "manager", uid: manager, permissions: [] });
  const staffing = { headcount: 6, opens: "14:00", closes: "22:00" };
  const shift = {
    shiftId,
    shift: "Default",
    starts: "14:00",
    ends: "22:00",
    break: 30,
    grace: 5,
    minimum: 2,
    cutoff: 30,
  };
  await assert.rejects(call("branch_settings", staffing, manager), /denied/);
  await assert.rejects(call("shift_settings", shift, manager), /denied/);
  await call("manager", {
    uid: manager,
    enabled: true,
    permissions: ["settings"],
  });
  await call("branch_settings", staffing, manager);
  const day = "2025-01-01";
  let employee;
  for (let i = 0; i < 7; i++)
    ({ employee } = await call("employee", {
      name: "Example " + i,
      phone: "0",
      shiftId,
      day,
      position: "Test",
    }));
  await call("assign", { employee, day, shiftId });
  assert.equal(
    (await call("snapshot", { day })).days[0].status,
    "Rules pending",
  );
  await assert.rejects(call("estimate", { day }), /Complete shift rules/);
  await call("shift_settings", shift, manager);
  await call("correct", {
    employee,
    day,
    status: "Manual",
    arrival: day + "T14:00:00+05:30",
    departure: day + "T22:00:00+05:30",
    reason: "QA",
  });
  await call("shift_settings", {
    ...shift,
    break: 0,
    grace: 12,
    cutoff: 0,
    minimum: 0,
  });
  await assert.rejects(call("shift_settings", { ...shift, break: 480 }));
  await assert.rejects(call("branch_settings", { ...staffing, headcount: -2 }));
  const current = await call("snapshot");
  assert.equal(current.employees.length, 7);
  assert.equal(current.branch.headcount, 6);
  assert.equal(current.days[0].break_min, 0);
  assert.equal(current.shifts[0].minimum, 0);
  const old = (await call("snapshot", { day })).days[0];
  assert.equal(old.minutes, 450);
  assert.equal(old.grace, 5);
  assert.equal(old.cutoff, 30);
  assert.equal(current.audit[0].detail.before.break_min, 30);
});
test("Supabase SQL bundle on simulated auth and storage schemas, private grants and owner bootstrap", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create schema auth;create schema storage;create role anon;create role authenticated;create role service_role;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean default false);
 alter default privileges in schema public grant execute on functions to anon,authenticated;`);
  await assert.rejects(db.exec(setupSQL()), /one confirmed owner/);
  await db.exec("rollback");
  await db.exec(
    "insert into auth.users(id,email,email_confirmed_at) values(gen_random_uuid(),'test@example.invalid',now())",
  );
  await db.exec(setupSQL());
  for (const role of ["anon", "authenticated", "service_role"]) {
    const result = await db.query<{ ok: boolean }>(
      `select has_function_privilege($1::name,'public.dripzy(uuid,text,jsonb,uuid)','execute') ok`,
      [role],
    );
    assert.equal(result.rows[0].ok, role === "service_role");
  }
  assert.equal(
    (await db.query("select * from storage.buckets where public")).rows.length,
    0,
  );
  const login = await db.query<{ uid: string }>(
    "select uid from workforce.members where role='owner'",
  );
  await db.exec("set role service_role");
  const snap = await db.query<{ v: any }>(
    "select public.dripzy($1,'snapshot') v",
    [login.rows[0].uid],
  );
  assert.equal(snap.rows[0].v.setup, true);
  await db.exec("reset role");
  await assert.rejects(db.exec(setupSQL()), /already exists/);
  await db.exec("rollback");
});
