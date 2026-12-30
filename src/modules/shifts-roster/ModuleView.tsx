import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { SHIFTS_ROSTER_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "shifts-roster")!;

export function ShiftsRosterView() {
  return <ModuleShell module={definition} contract={SHIFTS_ROSTER_CONTRACT} />;
}
