/**
 * Centralized REST API endpoint registry.
 * Dynamic business operations always execute via authenticated backend APIs.
 */
export const API_ENDPOINTS = {
  auth: {
    session: "/api/v1/auth/session",
    activate: "/api/v1/auth/activate",
    mfaVerify: "/api/v1/auth/mfa/verify",
    logout: "/api/v1/auth/logout",
  },
  employees: "/api/v1/employees",
  attendance: "/api/v1/attendance",
  verification: "/api/v1/verification",
  gateway: "/api/v1/gateway",
  shifts: "/api/v1/shifts",
  weekOffs: "/api/v1/week-offs",
  leave: "/api/v1/leave",
  advances: "/api/v1/advances",
  payroll: "/api/v1/payroll",
  reports: "/api/v1/reports",
  storage: "/api/v1/storage",
  notifications: "/api/v1/notifications",
  settings: "/api/v1/settings",
  audit: "/api/v1/audit",
  workforceEdge: "",
} as const;
