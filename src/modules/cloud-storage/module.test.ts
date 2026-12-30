import test from "node:test";
import assert from "node:assert/strict";
import { canAccessCloudStorage } from "./permissions.ts";
import { validateCloudStoragePayload } from "./validation.ts";
import { CLOUD_STORAGE_CONTRACT } from "./types.ts";

test("Cloud Storage: contract metadata is defined", () => {
  assert.equal(CLOUD_STORAGE_CONTRACT.moduleId, "cloud-storage");
  assert.equal(CLOUD_STORAGE_CONTRACT.apiPrefix, "/api/v1/storage");
});

test("Cloud Storage: denies unauthenticated access", () => {
  assert.equal(canAccessCloudStorage(null).allowed, false);
});

test("Cloud Storage: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessCloudStorage({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Cloud Storage: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessCloudStorage({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Cloud Storage: validates payload shape", () => {
  assert.equal(validateCloudStoragePayload(null).valid, false);
  assert.equal(validateCloudStoragePayload([]).valid, false);
  assert.equal(validateCloudStoragePayload({}).valid, true);
});
