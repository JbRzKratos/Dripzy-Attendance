import { database } from "./db.ts";
import { mkdir, mkdtemp } from "node:fs/promises";
import assert from "node:assert/strict";
await mkdir(".local", { recursive: true });
const path = await mkdtemp(".local/persistence-");
const before = await database(path);
await before.call("setup", {
  name: "DRIPZY",
  branch: "Persistence test",
  address: "Test",
  headcount: 1,
  opens: "14:00",
  closes: "22:00",
  wifi: "Sample",
  shift: "Default",
  starts: "14:00",
  ends: "22:00",
  break: 0,
  grace: 0,
  cutoff: 0,
  minimum: 1,
});
await before.db.close();
const after = await database(path);
assert.equal((await after.call("snapshot")).branch.name, "Persistence test");
await after.db.close();
console.log("Restart and migration tracking passed");
