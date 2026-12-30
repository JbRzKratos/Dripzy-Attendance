import test from "node:test";
import assert from "node:assert/strict";
import { canAccessWifiRestriction } from "./permissions.ts";
import { validateWifiRestrictionPayload } from "./validation.ts";
import { WIFI_RESTRICTION_CONTRACT } from "./types.ts";

test("DRIPZY Wi-Fi Restriction: contract metadata is defined", () => {
  assert.equal(WIFI_RESTRICTION_CONTRACT.moduleId, "wifi-restriction");
  assert.equal(WIFI_RESTRICTION_CONTRACT.apiPrefix, "/api/v1/gateway");
});

test("DRIPZY Wi-Fi Restriction: denies unauthenticated access", () => {
  assert.equal(canAccessWifiRestriction(null).allowed, false);
});

test("DRIPZY Wi-Fi Restriction: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessWifiRestriction({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("DRIPZY Wi-Fi Restriction: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessWifiRestriction({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("DRIPZY Wi-Fi Restriction: validates payload shape", () => {
  assert.equal(validateWifiRestrictionPayload(null).valid, false);
  assert.equal(validateWifiRestrictionPayload([]).valid, false);
  assert.equal(validateWifiRestrictionPayload({}).valid, true);
});
