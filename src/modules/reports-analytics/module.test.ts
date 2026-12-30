import test from "node:test";
import assert from "node:assert/strict";
import { canAccessReportsAnalytics } from "./permissions.ts";
import { validateReportsAnalyticsPayload } from "./validation.ts";
import { REPORTS_ANALYTICS_CONTRACT } from "./types.ts";

test("Reports & Analytics: contract metadata is defined", () => {
  assert.equal(REPORTS_ANALYTICS_CONTRACT.moduleId, "reports-analytics");
  assert.equal(REPORTS_ANALYTICS_CONTRACT.apiPrefix, "/api/v1/reports");
});

test("Reports & Analytics: denies unauthenticated access", () => {
  assert.equal(canAccessReportsAnalytics(null).allowed, false);
});

test("Reports & Analytics: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessReportsAnalytics({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Reports & Analytics: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessReportsAnalytics({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Reports & Analytics: validates payload shape", () => {
  assert.equal(validateReportsAnalyticsPayload(null).valid, false);
  assert.equal(validateReportsAnalyticsPayload([]).valid, false);
  assert.equal(validateReportsAnalyticsPayload({}).valid, true);
});
