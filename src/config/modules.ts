export type ModuleId =
  | "auth-access"
  | "employees"
  | "attendance"
  | "face-liveness"
  | "wifi-restriction"
  | "shifts-roster"
  | "week-offs"
  | "leave"
  | "salary-advances"
  | "payroll"
  | "reports-analytics"
  | "cloud-storage"
  | "notifications"
  | "admin-settings"
  | "security-audit";

export type ModuleCategory =
  | "workforce"
  | "attendance"
  | "scheduling"
  | "finance"
  | "platform";

export type ModuleStatus = "foundation" | "contract-ready" | "planned";

export interface ModuleDefinition {
  id: ModuleId;
  order: number;
  name: string;
  shortName: string;
  slug: string;
  route: string;
  category: ModuleCategory;
  icon: string;
  status: ModuleStatus;
  summary: string;
  apiPrefix: string;
  requiredRoles: Array<"owner" | "manager" | "employee">;
  requiredPermission?: string;
  requiresDripzyWifiForStaff: boolean;
  requiresOwnerMfa: boolean;
  databaseTables: string[];
  integrations: string[];
}

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    id: "auth-access",
    order: 1,
    name: "Authentication & Access Control",
    shortName: "Auth & Access",
    slug: "auth-access",
    route: "/owner/auth-access",
    category: "platform",
    icon: "KeyRound",
    status: "foundation",
    summary:
      "Supabase Auth, owner TOTP MFA (AAL2), configurable manager permissions, staff ID activation, and 24-hour session cooldown contract.",
    apiPrefix: "/api/v1/auth",
    requiredRoles: ["owner"],
    requiredPermission: "admin.roles",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.members", "workforce.accounts"],
    integrations: ["supabase-auth"],
  },
  {
    id: "employees",
    order: 2,
    name: "Employee Management",
    shortName: "Employees",
    slug: "employees",
    route: "/owner/employees",
    category: "workforce",
    icon: "UsersRound",
    status: "contract-ready",
    summary:
      "Master employee directory, auto DZ IDs, joining dates, status lifecycle, masked identity references, profile photos, and salary history contracts.",
    apiPrefix: "/api/v1/employees",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "employees.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.employees", "workforce.salaries"],
    integrations: ["storage-private", "supabase-auth"],
  },
  {
    id: "attendance",
    order: 3,
    name: "Attendance Management",
    shortName: "Attendance",
    slug: "attendance",
    route: "/owner/attendance",
    category: "attendance",
    icon: "Clock3",
    status: "contract-ready",
    summary:
      "Server-timestamped check-in/out events, daily summaries, provisional absence handling, manual corrections, and dispute review contracts.",
    apiPrefix: "/api/v1/attendance",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "attendance.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: [
      "workforce.events",
      "workforce.days",
      "workforce.corrections",
    ],
    integrations: ["attendance-reconciliation", "photo-watermark", "storage-private"],
  },
  {
    id: "face-liveness",
    order: 4,
    name: "Face Liveness Verification",
    shortName: "Face Verification",
    slug: "face-liveness",
    route: "/owner/face-liveness",
    category: "attendance",
    icon: "ScanFace",
    status: "contract-ready",
    summary:
      "Provider-agnostic face verification contract supporting free Google ML Kit today and optional AWS Rekognition Face Liveness in the future (inactive).",
    apiPrefix: "/api/v1/verification",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "attendance.review",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.events", "workforce.requests"],
    integrations: ["google-ml-kit", "aws-rekognition-stub", "photo-watermark"],
  },
  {
    id: "wifi-restriction",
    order: 5,
    name: "DRIPZY Wi-Fi Restriction",
    shortName: "Wi-Fi Gateway",
    slug: "wifi-restriction",
    route: "/owner/wifi-restriction",
    category: "attendance",
    icon: "Wifi",
    status: "contract-ready",
    summary:
      "Server-enforced on-premises HTTPS gateway validation with HMAC signatures, nonce replay protection, private subnet checks, and device binding.",
    apiPrefix: "/api/v1/gateway",
    requiredRoles: ["owner"],
    requiredPermission: "gateway.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.gateways", "workforce.nonces"],
    integrations: ["cafe-gateway"],
  },
  {
    id: "shifts-roster",
    order: 6,
    name: "Shift & Roster Management",
    shortName: "Shifts & Roster",
    slug: "shifts-roster",
    route: "/owner/shifts-roster",
    category: "scheduling",
    icon: "CalendarDays",
    status: "contract-ready",
    summary:
      "Seven-day operating shifts, custom & overnight shifts, roster calendars, minimum staffing checks, and shift swap approval contracts.",
    apiPrefix: "/api/v1/shifts",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "roster.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.shifts", "workforce.assignments"],
    integrations: ["attendance-reconciliation"],
  },
  {
    id: "week-offs",
    order: 7,
    name: "Rotational Week-Off Management",
    shortName: "Week Offs",
    slug: "week-offs",
    route: "/owner/week-offs",
    category: "scheduling",
    icon: "CalendarHeart",
    status: "contract-ready",
    summary:
      "Individual rotational rest days across a seven-day cafe, employee week-off requests, direct assignments, and conflict protection.",
    apiPrefix: "/api/v1/week-offs",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "leave.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.requests", "workforce.days"],
    integrations: ["payroll-policy"],
  },
  {
    id: "leave",
    order: 8,
    name: "Leave Management",
    shortName: "Leave",
    slug: "leave",
    route: "/owner/leave",
    category: "scheduling",
    icon: "CalendarX2",
    status: "contract-ready",
    summary:
      "Separate planned and unplanned leave workflows, approval history, rescheduling, and configurable statutory/paid leave treatment.",
    apiPrefix: "/api/v1/leave",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "leave.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.requests", "workforce.days"],
    integrations: ["payroll-policy", "storage-private"],
  },
  {
    id: "salary-advances",
    order: 9,
    name: "Salary Advance Management",
    shortName: "Advances",
    slug: "salary-advances",
    route: "/owner/salary-advances",
    category: "finance",
    icon: "HandCoins",
    status: "contract-ready",
    summary:
      "Advance requests, pre-disbursement edits, disbursement confirmation, installment schedules, repayment ledger, and duplicate-deduction guards.",
    apiPrefix: "/api/v1/advances",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "payroll.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.advances", "workforce.ledger"],
    integrations: ["payroll-policy"],
  },
  {
    id: "payroll",
    order: 10,
    name: "Payroll Management",
    shortName: "Payroll",
    slug: "payroll",
    route: "/owner/payroll",
    category: "finance",
    icon: "ScrollText",
    status: "contract-ready",
    summary:
      "Server-side integer-paise payroll engine contract requiring explicit administrator-approved versioned policies before calculations are enabled.",
    apiPrefix: "/api/v1/payroll",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "payroll.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: [
      "workforce.policies",
      "workforce.periods",
      "workforce.payroll_rows",
    ],
    integrations: ["payroll-policy", "reports-export"],
  },
  {
    id: "reports-analytics",
    order: 11,
    name: "Reports & Analytics",
    shortName: "Reports",
    slug: "reports-analytics",
    route: "/owner/reports-analytics",
    category: "finance",
    icon: "FileChartColumn",
    status: "contract-ready",
    summary:
      "Attendance, working hours, late, absence, leave, advance ledger, payroll register, and payslip export contracts (CSV, Excel XLSX, PDF).",
    apiPrefix: "/api/v1/reports",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "reports.export",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.days", "workforce.ledger", "workforce.payroll_rows"],
    integrations: ["reports-export"],
  },
  {
    id: "cloud-storage",
    order: 12,
    name: "Cloud Storage",
    shortName: "Cloud Storage",
    slug: "cloud-storage",
    route: "/owner/cloud-storage",
    category: "platform",
    icon: "HardDrive",
    status: "foundation",
    summary:
      "Private object storage abstraction for attendance evidence and documents supporting Cloudflare R2 (10 GB free) and Supabase private buckets.",
    apiPrefix: "/api/v1/storage",
    requiredRoles: ["owner"],
    requiredPermission: "storage.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.events", "storage.buckets"],
    integrations: ["storage-private", "cloudflare-r2", "photo-watermark"],
  },
  {
    id: "notifications",
    order: 13,
    name: "Notifications",
    shortName: "Notifications",
    slug: "notifications",
    route: "/owner/notifications",
    category: "platform",
    icon: "Bell",
    status: "contract-ready",
    summary:
      "Free in-app notifications contract for check-ins, missing checkouts, approvals, shift changes, payroll finalization, and storage warnings.",
    apiPrefix: "/api/v1/notifications",
    requiredRoles: ["owner", "manager", "employee"],
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.notices"],
    integrations: [],
  },
  {
    id: "admin-settings",
    order: 14,
    name: "Administration & Settings",
    shortName: "Settings",
    slug: "admin-settings",
    route: "/owner/admin-settings",
    category: "platform",
    icon: "Settings",
    status: "foundation",
    summary:
      "Editable branch setup, staffing estimates, shift timing rules, grace periods, checkout windows, policy versioning, and environment readiness.",
    apiPrefix: "/api/v1/settings",
    requiredRoles: ["owner", "manager"],
    requiredPermission: "settings.manage",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: [
      "workforce.orgs",
      "workforce.branches",
      "workforce.shifts",
      "workforce.policies",
    ],
    integrations: ["payroll-policy", "cafe-gateway"],
  },
  {
    id: "security-audit",
    order: 15,
    name: "Security & Audit Logs",
    shortName: "Security & Audit",
    slug: "security-audit",
    route: "/owner/security-audit",
    category: "platform",
    icon: "ShieldAlert",
    status: "foundation",
    summary:
      "Tamper-resistant audit trail, access denial telemetry, RLS verification status, retention controls, and backup/restore checklist.",
    apiPrefix: "/api/v1/audit",
    requiredRoles: ["owner"],
    requiredPermission: "audit.read",
    requiresDripzyWifiForStaff: true,
    requiresOwnerMfa: true,
    databaseTables: ["workforce.audit", "workforce.nonces"],
    integrations: ["supabase-auth", "cafe-gateway"],
  },
];

export function getModuleBySlug(slug: string): ModuleDefinition | undefined {
  return MODULE_DEFINITIONS.find((m) => m.slug === slug);
}
