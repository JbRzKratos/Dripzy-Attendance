import test from "node:test";
import assert from "node:assert/strict";
import { canAccessSalaryAdvances } from "./permissions.ts";
import { validateSalaryAdvancesPayload } from "./validation.ts";
import { SALARY_ADVANCES_CONTRACT } from "./types.ts";

test("Salary Advance Management: contract metadata is defined", () => {
  assert.equal(SALARY_ADVANCES_CONTRACT.moduleId, "salary-advances");
  assert.equal(SALARY_ADVANCES_CONTRACT.apiPrefix, "/api/v1/advances");
});

test("Salary Advance Management: denies unauthenticated access", () => {
  assert.equal(canAccessSalaryAdvances(null).allowed, false);
});

test("Salary Advance Management: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessSalaryAdvances({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Salary Advance Management: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessSalaryAdvances({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Salary Advance Management: validates payload shape", () => {
  assert.equal(validateSalaryAdvancesPayload(null).valid, false);
  assert.equal(validateSalaryAdvancesPayload([]).valid, false);
  assert.equal(validateSalaryAdvancesPayload({}).valid, true);
});
