import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { SALARY_ADVANCES_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "salary-advances")!;

export function SalaryAdvancesView() {
  return <ModuleShell module={definition} contract={SALARY_ADVANCES_CONTRACT} />;
}
