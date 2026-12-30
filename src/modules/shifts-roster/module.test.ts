import test from "node:test";
import assert from "node:assert/strict";
import { canAccessShiftsRoster } from "./permissions.ts";
import { validateShiftsRosterPayload } from "./validation.ts";
import { SHIFTS_ROSTER_CONTRACT } from "./types.ts";

test("Shift & Roster Management: contract metadata is defined", () => {
  assert.equal(SHIFTS_ROSTER_CONTRACT.moduleId, "shifts-roster");
  assert.equal(SHIFTS_ROSTER_CONTRACT.apiPrefix, "/api/v1/shifts");
});

test("Shift & Roster Management: denies unauthenticated access", () => {
  assert.equal(canAccessShiftsRoster(null).allowed, false);
});

test("Shift & Roster Management: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessShiftsRoster({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Shift & Roster Management: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessShiftsRoster({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Shift & Roster Management: validates payload shape", () => {
  assert.equal(validateShiftsRosterPayload(null).valid, false);
  assert.equal(validateShiftsRosterPayload([]).valid, false);
  assert.equal(validateShiftsRosterPayload({}).valid, true);
});
