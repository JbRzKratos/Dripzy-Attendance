import test from "node:test";
import assert from "node:assert/strict";
import { canAccessAttendance } from "./permissions.ts";
import { validateAttendancePayload } from "./validation.ts";
import { ATTENDANCE_CONTRACT } from "./types.ts";

test("Attendance Management: contract metadata is defined", () => {
  assert.equal(ATTENDANCE_CONTRACT.moduleId, "attendance");
  assert.equal(ATTENDANCE_CONTRACT.apiPrefix, "/api/v1/attendance");
});

test("Attendance Management: denies unauthenticated access", () => {
  assert.equal(canAccessAttendance(null).allowed, false);
});

test("Attendance Management: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessAttendance({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Attendance Management: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessAttendance({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Attendance Management: validates payload shape", () => {
  assert.equal(validateAttendancePayload(null).valid, false);
  assert.equal(validateAttendancePayload([]).valid, false);
  assert.equal(validateAttendancePayload({}).valid, true);
});
