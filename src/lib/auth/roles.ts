export type UserRole = "owner" | "manager" | "employee";

export interface SessionActor {
  id: string;
  role: UserRole;
  permissions: string[];
  aal: "aal1" | "aal2";
  networkVerified: boolean;
}

export function hasRole(
  actor: SessionActor | null,
  allowed: UserRole[],
): boolean {
  if (!actor) return false;
  return allowed.includes(actor.role);
}

export function hasPermission(
  actor: SessionActor | null,
  permission?: string,
): boolean {
  if (!actor) return false;
  if (actor.role === "owner") return true;
  if (!permission) return true;
  return actor.permissions.includes(permission);
}

export function canAccessRoute(
  actor: SessionActor | null,
  requiredRoles: UserRole[],
  options: {
    requiredPermission?: string;
    requireMfaForAdmin?: boolean;
    requireWifiForStaff?: boolean;
  } = {},
): { allowed: boolean; reason?: string } {
  if (!actor) {
    return { allowed: false, reason: "Authentication required." };
  }
  if (!hasRole(actor, requiredRoles)) {
    return { allowed: false, reason: "Insufficient role for this module." };
  }
  if (
    options.requireMfaForAdmin !== false &&
    (actor.role === "owner" || actor.role === "manager") &&
    actor.aal !== "aal2"
  ) {
    return { allowed: false, reason: "Two-factor verification (AAL2) required." };
  }
  if (
    options.requireWifiForStaff !== false &&
    actor.role === "employee" &&
    !actor.networkVerified
  ) {
    return {
      allowed: false,
      reason:
        "Please connect to the authorized DRIPZY Wi-Fi network to access the staff application.",
    };
  }
  if (!hasPermission(actor, options.requiredPermission)) {
    return {
      allowed: false,
      reason: "Missing required module permission.",
    };
  }
  return { allowed: true };
}
