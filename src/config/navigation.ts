import { MODULE_DEFINITIONS, type ModuleCategory } from "./modules.ts";

export interface NavItem {
  label: string;
  href: string;
  icon: string;
  badge?: string;
  category?: ModuleCategory;
  description?: string;
}

export const PUBLIC_NAV: NavItem[] = [
  { label: "Overview", href: "/", icon: "Home" },
  { label: "Architecture", href: "/status", icon: "Layers" },
  { label: "Privacy", href: "/privacy", icon: "ShieldCheck" },
  { label: "Sign In", href: "/login", icon: "LogIn" },
];

export const OWNER_OVERVIEW_NAV: NavItem = {
  label: "Dashboard",
  href: "/owner",
  icon: "LayoutDashboard",
  description: "Live workforce overview and quick actions",
};

export const OWNER_NAV_GROUPS: Array<{
  title: string;
  category: ModuleCategory;
  items: NavItem[];
}> = (
  [
    { title: "Core Workforce", category: "workforce" },
    { title: "Attendance & Security", category: "attendance" },
    { title: "Scheduling & Time Off", category: "scheduling" },
    { title: "Finance & Payroll", category: "finance" },
    { title: "Platform & Governance", category: "platform" },
  ] as const
).map((group) => ({
  ...group,
  items: MODULE_DEFINITIONS.filter((m) => m.category === group.category).map(
    (m) => ({
      label: m.shortName,
      href: m.route,
      icon: m.icon,
      category: m.category,
      description: m.summary,
    }),
  ),
}));

export const STAFF_NAV: NavItem[] = [
  { label: "Home", href: "/staff", icon: "Home" },
  { label: "My Shifts", href: "/staff/shifts", icon: "CalendarDays" },
  { label: "Requests", href: "/staff/requests", icon: "ClipboardList" },
  { label: "My Salary", href: "/staff/salary", icon: "Wallet" },
  { label: "Profile", href: "/staff/profile", icon: "User" },
];
