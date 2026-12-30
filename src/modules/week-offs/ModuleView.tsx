import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { WEEK_OFFS_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "week-offs")!;

export function WeekOffsView() {
  return <ModuleShell module={definition} contract={WEEK_OFFS_CONTRACT} />;
}
