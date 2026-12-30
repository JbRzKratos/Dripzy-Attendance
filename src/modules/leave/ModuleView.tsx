import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { LEAVE_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "leave")!;

export function LeaveView() {
  return <ModuleShell module={definition} contract={LEAVE_CONTRACT} />;
}
