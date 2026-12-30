import { CircleDashed, CircleExclamation, Tray } from "@gravity-ui/icons";
import type { ReactNode } from "react";

export function LoadingState({
  label = "Loading data securely…",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 py-12 text-center text-muted"
    >
      <CircleDashed className="h-6 w-6 animate-spin text-[var(--accent-text)]" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
        {icon ?? <Tray className="h-6 w-6" />}
      </div>
      <h2 className="text-base font-semibold text-[var(--ink-strong)]">{title}</h2>
      <p className="text-sm text-muted max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="status-bad flex flex-wrap items-start justify-between gap-3 rounded-xl p-4"
    >
      <div className="flex items-start gap-3">
        <CircleExclamation className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs opacity-90 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#a13428] cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}
