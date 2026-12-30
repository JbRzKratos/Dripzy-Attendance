import test from "node:test";
import assert from "node:assert/strict";
import { canAccessLeave } from "./permissions.ts";
import { validateLeavePayload } from "./validation.ts";
import { LEAVE_CONTRACT } from "./types.ts";

test("Leave Management: contract metadata is defined", () => {
  assert.equal(LEAVE_CONTRACT.moduleId, "leave");
  assert.equal(LEAVE_CONTRACT.apiPrefix, "/api/v1/leave");
});

test("Leave Management: denies unauthenticated access", () => {
  assert.equal(canAccessLeave(null).allowed, false);
});

test("Leave Management: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessLeave({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Leave Management: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessLeave({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Leave Management: validates payload shape", () => {
  assert.equal(validateLeavePayload(null).valid, false);
  assert.equal(validateLeavePayload([]).valid, false);
  assert.equal(validateLeavePayload({}).valid, true);
});
