import test from "node:test";
import assert from "node:assert/strict";
import { canAccessEmployees } from "./permissions.ts";
import { validateEmployeesPayload } from "./validation.ts";
import { EMPLOYEES_CONTRACT } from "./types.ts";

test("Employee Management: contract metadata is defined", () => {
  assert.equal(EMPLOYEES_CONTRACT.moduleId, "employees");
  assert.equal(EMPLOYEES_CONTRACT.apiPrefix, "/api/v1/employees");
});

test("Employee Management: denies unauthenticated access", () => {
  assert.equal(canAccessEmployees(null).allowed, false);
});

test("Employee Management: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessEmployees({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Employee Management: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessEmployees({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Employee Management: validates payload shape", () => {
  assert.equal(validateEmployeesPayload(null).valid, false);
  assert.equal(validateEmployeesPayload([]).valid, false);
  assert.equal(validateEmployeesPayload({}).valid, true);
});
