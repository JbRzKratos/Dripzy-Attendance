import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { CLOUD_STORAGE_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "cloud-storage")!;

export function CloudStorageView() {
  return <ModuleShell module={definition} contract={CLOUD_STORAGE_CONTRACT} />;
}
