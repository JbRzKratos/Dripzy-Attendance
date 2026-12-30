import test from "node:test";
import assert from "node:assert/strict";
import { canAccessWeekOffs } from "./permissions.ts";
import { validateWeekOffsPayload } from "./validation.ts";
import { WEEK_OFFS_CONTRACT } from "./types.ts";

test("Rotational Week-Off Management: contract metadata is defined", () => {
  assert.equal(WEEK_OFFS_CONTRACT.moduleId, "week-offs");
  assert.equal(WEEK_OFFS_CONTRACT.apiPrefix, "/api/v1/week-offs");
});

test("Rotational Week-Off Management: denies unauthenticated access", () => {
  assert.equal(canAccessWeekOffs(null).allowed, false);
});

test("Rotational Week-Off Management: owner with AAL2 MFA is allowed", () => {
  assert.equal(
    canAccessWeekOffs({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal2",
      networkVerified: true,
    }).allowed,
    true,
  );
});

test("Rotational Week-Off Management: owner without AAL2 MFA is blocked", () => {
  assert.equal(
    canAccessWeekOffs({
      id: "00000000-0000-0000-0000-000000000001",
      role: "owner",
      permissions: [],
      aal: "aal1",
      networkVerified: true,
    }).allowed,
    false,
  );
});

test("Rotational Week-Off Management: validates payload shape", () => {
  assert.equal(validateWeekOffsPayload(null).valid, false);
  assert.equal(validateWeekOffsPayload([]).valid, false);
  assert.equal(validateWeekOffsPayload({}).valid, true);
});
