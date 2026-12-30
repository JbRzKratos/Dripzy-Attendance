import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { REPORTS_ANALYTICS_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "reports-analytics")!;

export function ReportsAnalyticsView() {
  return <ModuleShell module={definition} contract={REPORTS_ANALYTICS_CONTRACT} />;
}
