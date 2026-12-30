import { ShieldExclamation } from "@gravity-ui/icons";
import type { ReactNode } from "react";
import { BRAND } from "../../config/brand.ts";
import { STAFF_NAV } from "../../config/navigation.ts";
import { NavIcon } from "../ui/Icon.tsx";
import { ThemeToggle } from "../ui/ThemeToggle.tsx";

export function StaffShell({
  currentPath,
  title,
  children,
}: {
  currentPath: string;
  title: string;
  children: ReactNode;
}) {
  const normalized = currentPath.replace(/\/$/, "") || "/";

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 bg-[var(--sidebar-bg)] px-4 text-white">
        <a href="/staff" className="flex items-center gap-2">
          <img
            src={BRAND.assets.wordmark}
            alt={BRAND.name}
            className="h-6 w-auto"
          />
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            Staff
          </span>
        </a>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-xs text-[var(--sidebar-muted)]">
            {title}
          </span>
          <ThemeToggle compact />
        </div>
      </header>

      <div className="border-b border-theme bg-[var(--warn-bg)] text-[var(--warn-ink)] px-4 py-2.5">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 text-xs font-medium">
          <ShieldExclamation className="h-4 w-4 shrink-0" />
          <span>{BRAND.wifiPolicyMessage}</span>
        </div>
      </div>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 pb-24">
        {children}
      </main>

      <nav
        aria-label="Employee navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-theme bg-[var(--bg-elevated)]"
      >
        <div className="mx-auto flex max-w-3xl items-center justify-around py-2 px-1">
          {STAFF_NAV.map((item) => {
            const active =
              item.href === "/staff"
                ? normalized === "/staff"
                : normalized.startsWith(item.href);
            return (
              <a
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                  active ? "text-[var(--accent-text)]" : "text-muted"
                }`}
              >
                <NavIcon name={item.icon} className="h-4 w-4" />
                <span>{item.label}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
