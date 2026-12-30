import test from "node:test";
import assert from "node:assert/strict";
import { canAccessPayroll } from "./permissions.ts";
import { validatePayrollPayload } from "./validation.ts";
import { PAYROLL_CONTRACT } from "./types.ts";

test("Payroll Management: contract metadata is defined", () => {
  assert.equal(PAYROLL_CONTRACT.moduleId, "payroll");
  assert.equal(PAYROLL_CONTRACT.apiPrefix, "/api/v1/payroll");
});

test("Payroll Management: denies unauthenticated access", () => {
  assert.equal(canAccessPayroll(null).allowed, false);
});

test("Payroll Management: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessPayroll({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Payroll Management: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessPayroll({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Payroll Management: validates payload shape", () => {
  assert.equal(validatePayrollPayload(null).valid, false);
  assert.equal(validatePayrollPayload([]).valid, false);
  assert.equal(validatePayrollPayload({}).valid, true);
});
