import test from "node:test";
import assert from "node:assert/strict";
import { canAccessFaceLiveness } from "./permissions.ts";
import { validateFaceLivenessPayload } from "./validation.ts";
import { FACE_LIVENESS_CONTRACT } from "./types.ts";

test("Face Liveness Verification: contract metadata is defined", () => {
  assert.equal(FACE_LIVENESS_CONTRACT.moduleId, "face-liveness");
  assert.equal(FACE_LIVENESS_CONTRACT.apiPrefix, "/api/v1/verification");
});

test("Face Liveness Verification: denies unauthenticated access", () => {
  assert.equal(canAccessFaceLiveness(null).allowed, false);
});

test("Face Liveness Verification: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessFaceLiveness({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Face Liveness Verification: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessFaceLiveness({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Face Liveness Verification: validates payload shape", () => {
  assert.equal(validateFaceLivenessPayload(null).valid, false);
  assert.equal(validateFaceLivenessPayload([]).valid, false);
  assert.equal(validateFaceLivenessPayload({}).valid, true);
});
