import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { NOTIFICATIONS_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "notifications")!;

export function NotificationsView() {
  return <ModuleShell module={definition} contract={NOTIFICATIONS_CONTRACT} />;
}
