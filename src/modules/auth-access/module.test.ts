import test from "node:test";
import assert from "node:assert/strict";
import { canAccessAuthAccess } from "./permissions.ts";
import { validateAuthAccessPayload } from "./validation.ts";
import { AUTH_ACCESS_CONTRACT } from "./types.ts";

test("Authentication & Access Control: contract metadata is defined", () => {
  assert.equal(AUTH_ACCESS_CONTRACT.moduleId, "auth-access");
  assert.equal(AUTH_ACCESS_CONTRACT.apiPrefix, "/api/v1/auth");
});

test("Authentication & Access Control: denies unauthenticated access", () => {
  assert.equal(canAccessAuthAccess(null).allowed, false);
});

test("Authentication & Access Control: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessAuthAccess({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Authentication & Access Control: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessAuthAccess({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Authentication & Access Control: validates payload shape", () => {
  assert.equal(validateAuthAccessPayload(null).valid, false);
  assert.equal(validateAuthAccessPayload([]).valid, false);
  assert.equal(validateAuthAccessPayload({}).valid, true);
});
