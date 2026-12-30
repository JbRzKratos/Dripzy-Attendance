import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { AUTH_ACCESS_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "auth-access")!;

export function AuthAccessView() {
  return <ModuleShell module={definition} contract={AUTH_ACCESS_CONTRACT} />;
}
