import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { ADMIN_SETTINGS_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "admin-settings")!;

export function AdminSettingsView() {
  return <ModuleShell module={definition} contract={ADMIN_SETTINGS_CONTRACT} />;
}
