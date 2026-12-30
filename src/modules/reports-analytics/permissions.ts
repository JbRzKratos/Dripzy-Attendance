import { canAccessRoute, type SessionActor } from "../../lib/auth/roles.ts";

export const MODULE_ROLES = ["owner","manager"] as const;
export const MODULE_PERMISSION = "reports.export";
export const REQUIRES_OWNER_MFA = true;
export const REQUIRES_DRIPZY_WIFI_FOR_STAFF = true;

export function canAccessReportsAnalytics(actor: SessionActor | null) {
  return canAccessRoute(actor, [...MODULE_ROLES], {
    requiredPermission: MODULE_PERMISSION,
    requireMfaForAdmin: REQUIRES_OWNER_MFA,
    requireWifiForStaff: REQUIRES_DRIPZY_WIFI_FOR_STAFF,
  });
}
