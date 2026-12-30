import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { ATTENDANCE_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "attendance")!;

export function AttendanceView() {
  return <ModuleShell module={definition} contract={ATTENDANCE_CONTRACT} />;
}
