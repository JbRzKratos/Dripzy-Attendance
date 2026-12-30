import { Moon, Sun } from "@gravity-ui/icons";
import { useEffect, useState } from "react";
import {
  applyTheme,
  resolveInitialTheme,
  type ThemeMode,
} from "../../config/theme.ts";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<ThemeMode>("light");

  useEffect(() => {
    setMode(resolveInitialTheme());
  }, []);

  const toggle = () => {
    const next: ThemeMode = mode === "dark" ? "light" : "dark";
    setMode(next);
    applyTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${mode === "dark" ? "light" : "dark"} theme`}
      title={`Switch to ${mode === "dark" ? "light" : "dark"} theme`}
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3 min-h-9 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)] cursor-pointer transition"
    >
      {mode === "dark" ? (
        <Sun className="h-4 w-4 text-[var(--accent)]" />
      ) : (
        <Moon className="h-4 w-4 text-[var(--muted)]" />
      )}
      {!compact && <span>{mode === "dark" ? "Light" : "Dark"}</span>}
    </button>
  );
}
