import { Bars, ShieldCheck, Xmark } from "@gravity-ui/icons";
import { useState, type ReactNode } from "react";
import { BRAND } from "../../config/brand.ts";
import {
  OWNER_NAV_GROUPS,
  OWNER_OVERVIEW_NAV,
} from "../../config/navigation.ts";
import { NavIcon } from "../ui/Icon.tsx";
import { ThemeToggle } from "../ui/ThemeToggle.tsx";

export function OwnerShell({
  currentPath,
  title,
  children,
}: {
  currentPath: string;
  title: string;
  children: ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const normalized = currentPath.replace(/\/$/, "") || "/";

  const isActive = (href: string) =>
    href === "/owner"
      ? normalized === "/owner"
      : normalized === href || normalized.startsWith(href + "/");

  const sidebarContent = (
    <div className="flex h-full flex-col gap-5 px-3.5 py-5 text-[var(--sidebar-ink)]">
      <div className="flex items-center justify-between px-2">
        <a href="/owner" className="flex items-center gap-2">
          <img
            src={BRAND.assets.wordmark}
            alt={BRAND.name}
            className="h-7 w-auto"
          />
        </a>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-1.5 text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] cursor-pointer"
        >
          <Xmark className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto pr-1" aria-label="Owner modules">
        <div>
          <a
            href={OWNER_OVERVIEW_NAV.href}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isActive(OWNER_OVERVIEW_NAV.href)
                ? "bg-[var(--sidebar-active)] text-[var(--sidebar-accent)]"
                : "text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-white"
            }`}
          >
            <NavIcon name={OWNER_OVERVIEW_NAV.icon} />
            <span>{OWNER_OVERVIEW_NAV.label}</span>
          </a>
        </div>

        {OWNER_NAV_GROUPS.map((group) => (
          <div key={group.category} className="space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-[var(--sidebar-muted)]/70">
              {group.title}
            </p>
            {group.items.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  isActive(item.href)
                    ? "bg-[var(--sidebar-active)] text-[var(--sidebar-accent)]"
                    : "text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-white"
                }`}
              >
                <NavIcon name={item.icon} />
                <span className="truncate">{item.label}</span>
              </a>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 pt-4 px-2 space-y-2 text-xs text-[var(--sidebar-muted)]">
        <div className="flex items-center gap-2 text-[var(--sidebar-accent)] font-semibold">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{BRAND.branchDisplay}</span>
        </div>
        <p className="leading-relaxed">
          {BRAND.timezone} · {BRAND.currency}
        </p>
        <a
          href="/login/owner"
          className="inline-block text-[var(--sidebar-ink)] underline underline-offset-4 hover:text-[var(--sidebar-accent)]"
        >
          Owner sign in
        </a>
      </div>
    </div>
  );

  const mobileBottom = [
    { label: "Home", href: "/owner", icon: "LayoutDashboard" },
    { label: "Staff", href: "/owner/employees", icon: "UsersRound" },
    { label: "Attend", href: "/owner/attendance", icon: "Clock3" },
    { label: "Roster", href: "/owner/shifts-roster", icon: "CalendarDays" },
    { label: "More", href: "/owner/admin-settings", icon: "Settings" },
  ];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden lg:block sticky top-0 h-dvh bg-[var(--sidebar-bg)] border-r border-white/5">
        {sidebarContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-dvh bg-[var(--sidebar-bg)] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-theme bg-[var(--bg-elevated)]/95 backdrop-blur px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-theme hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Bars className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--ink-strong)]">
              {title}
            </p>
            <p className="hidden sm:block text-[11px] text-muted">
              {BRAND.productName} · Astro + shadcn/ui + Gravity Icons
            </p>
          </div>
          <a
            href="/"
            className="hidden sm:inline-flex items-center rounded-xl border border-theme px-3 min-h-9 text-xs font-medium hover:bg-[var(--bg-subtle)]"
          >
            Public home
          </a>
          <ThemeToggle compact />
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-12">
          {children}
        </main>

        <nav
          aria-label="Quick navigation"
          className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-theme bg-[var(--bg-elevated)] py-2 px-1"
        >
          {mobileBottom.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                isActive(item.href)
                  ? "text-[var(--accent-text)]"
                  : "text-muted"
              }`}
            >
              <NavIcon name={item.icon} className="h-4 w-4" />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}
