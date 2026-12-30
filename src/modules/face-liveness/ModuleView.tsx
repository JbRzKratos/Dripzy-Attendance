import { ModuleShell } from "../../components/modules/ModuleShell.tsx";
import { MODULE_DEFINITIONS } from "../../config/modules.ts";
import { FACE_LIVENESS_CONTRACT } from "./types.ts";

const definition = MODULE_DEFINITIONS.find((m) => m.id === "face-liveness")!;

export function FaceLivenessView() {
  return <ModuleShell module={definition} contract={FACE_LIVENESS_CONTRACT} />;
}
