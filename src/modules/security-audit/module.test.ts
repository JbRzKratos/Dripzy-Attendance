import test from "node:test";
import assert from "node:assert/strict";
import { canAccessSecurityAudit } from "./permissions.ts";
import { validateSecurityAuditPayload } from "./validation.ts";
import { SECURITY_AUDIT_CONTRACT } from "./types.ts";

test("Security & Audit Logs: contract metadata is defined", () => {
  assert.equal(SECURITY_AUDIT_CONTRACT.moduleId, "security-audit");
  assert.equal(SECURITY_AUDIT_CONTRACT.apiPrefix, "/api/v1/audit");
});

test("Security & Audit Logs: denies unauthenticated access", () => {
  assert.equal(canAccessSecurityAudit(null).allowed, false);
});

test("Security & Audit Logs: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessSecurityAudit({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Security & Audit Logs: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessSecurityAudit({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Security & Audit Logs: validates payload shape", () => {
  assert.equal(validateSecurityAuditPayload(null).valid, false);
  assert.equal(validateSecurityAuditPayload([]).valid, false);
  assert.equal(validateSecurityAuditPayload({}).valid, true);
});
