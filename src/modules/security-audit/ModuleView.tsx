import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { SECURITY_AUDIT_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "security-audit")!;

export function SecurityAuditView() {
  return <ModuleShell module={definition} contract={SECURITY_AUDIT_CONTRACT} />;
}
