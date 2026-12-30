import test from "node:test";
import assert from "node:assert/strict";
import { canAccessNotifications } from "./permissions.ts";
import { validateNotificationsPayload } from "./validation.ts";
import { NOTIFICATIONS_CONTRACT } from "./types.ts";

test("Notifications: contract metadata is defined", () => {
  assert.equal(NOTIFICATIONS_CONTRACT.moduleId, "notifications");
  assert.equal(NOTIFICATIONS_CONTRACT.apiPrefix, "/api/v1/notifications");
});

test("Notifications: denies unauthenticated access", () => {
  assert.equal(canAccessNotifications(null).allowed, false);
});

test("Notifications: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessNotifications({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Notifications: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessNotifications({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Notifications: validates payload shape", () => {
  assert.equal(validateNotificationsPayload(null).valid, false);
  assert.equal(validateNotificationsPayload([]).valid, false);
  assert.equal(validateNotificationsPayload({}).valid, true);
});
