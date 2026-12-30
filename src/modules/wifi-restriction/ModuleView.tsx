import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { WIFI_RESTRICTION_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "wifi-restriction")!;

export function WifiRestrictionView() {
  return <ModuleShell module={definition} contract={WIFI_RESTRICTION_CONTRACT} />;
}
