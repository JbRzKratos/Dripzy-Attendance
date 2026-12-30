import test from "node:test";
import assert from "node:assert/strict";
import { canAccessAdminSettings } from "./permissions.ts";
import { validateAdminSettingsPayload } from "./validation.ts";
import { ADMIN_SETTINGS_CONTRACT } from "./types.ts";

test("Administration & Settings: contract metadata is defined", () => {
  assert.equal(ADMIN_SETTINGS_CONTRACT.moduleId, "admin-settings");
  assert.equal(ADMIN_SETTINGS_CONTRACT.apiPrefix, "/api/v1/settings");
});

test("Administration & Settings: denies unauthenticated access", () => {
  assert.equal(canAccessAdminSettings(null).allowed, false);
});

test("Administration & Settings: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessAdminSettings({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Administration & Settings: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessAdminSettings({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Administration & Settings: validates payload shape", () => {
  assert.equal(validateAdminSettingsPayload(null).valid, false);
  assert.equal(validateAdminSettingsPayload([]).valid, false);
  assert.equal(validateAdminSettingsPayload({}).valid, true);
});
