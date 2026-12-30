import { Database, Lock, PlugConnection, ShieldCheck, Wrench } from "@gravity-ui/icons";
import type { ModuleDefinition } from "../../config/modules.ts";
import { Badge, Card, PageHeader } from "../ui/Surface.tsx";
import { NavIcon } from "../ui/Icon.tsx";
import { EmptyState as Empty } from "../ui/Feedback.tsx";

export interface ModuleContractView {
  moduleId: string;
  apiPrefix: string;
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export function ModuleShell({
  module,
  contract,
}: {
  module: ModuleDefinition;
  contract: ModuleContractView;
}) {
  const tone =
    module.status === "foundation"
      ? "good"
      : module.status === "contract-ready"
        ? "warn"
        : "neutral";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Module ${String(module.order).padStart(2, "0")} · ${module.category}`}
        title={module.name}
        description={module.summary}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={tone}>
              <Wrench className="h-3.5 w-3.5" />
              {module.status === "foundation"
                ? "Foundation active"
                : "Shell & contract ready"}
            </Badge>
            <Badge tone="info">
              <Lock className="h-3.5 w-3.5" />
              {module.requiresOwnerMfa ? "MFA AAL2" : "Role gated"}
            </Badge>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted mb-3">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-text)]" />
            Access Policy
          </div>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-2 border-b border-theme pb-2">
              <dt className="text-muted">Allowed roles</dt>
              <dd className="font-semibold capitalize">
                {module.requiredRoles.join(", ")}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-theme pb-2">
              <dt className="text-muted">Permission key</dt>
              <dd className="font-mono text-xs">
                {module.requiredPermission ?? "role-only"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Staff Wi-Fi gate</dt>
              <dd className="font-semibold">
                {module.requiresDripzyWifiForStaff ? "Required (gateway)" : "Optional"}
              </dd>
            </div>
          </dl>
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted mb-3">
            <Database className="h-4 w-4 text-[var(--accent-text)]" />
            REST & Data Contract
          </div>
          <p className="text-xs text-muted mb-2">REST API Prefix</p>
          <code className="block rounded-lg surface-subtle px-3 py-2 text-xs font-mono break-all mb-3">
            {contract.apiPrefix}
          </code>
          <p className="text-xs text-muted mb-2">Private PostgreSQL Tables</p>
          <div className="flex flex-wrap gap-1.5">
            {contract.databaseTables.map((t) => (
              <span
                key={t}
                className="rounded-md surface-subtle px-2 py-1 font-mono text-[11px]"
              >
                {t}
              </span>
            ))}
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted mb-3">
            <PlugConnection className="h-4 w-4 text-[var(--accent-text)]" />
            Integration Hooks
          </div>
          {contract.integrations.length ? (
            <div className="flex flex-wrap gap-2">
              {contract.integrations.map((hook) => (
                <Badge key={hook} tone="neutral">
                  {hook}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              Self-contained module with no external provider dependency.
            </p>
          )}
          <p className="mt-4 text-xs text-muted">
            Module path:{" "}
            <code className="font-mono">src/modules/{module.slug}/</code>
          </p>
        </Card>
      </div>

      <Card>
        <Empty
          icon={<NavIcon name={module.icon} className="h-6 w-6" />}
          title="Module UI shell ready for phased implementation"
          description="No dummy employee records, hardcoded salary formulas, or fake production data are embedded here. Business screens and live REST calls will be implemented individually in this module once approved."
        />
      </Card>
    </div>
  );
}
