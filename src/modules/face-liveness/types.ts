export type FaceLivenessStatus = "idle" | "loading" | "ready" | "error";

export interface FaceLivenessRecord {
  id: string;
  branchId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface FaceLivenessModuleContract {
  moduleId: "face-liveness";
  apiPrefix: "/api/v1/verification";
  databaseTables: readonly string[];
  integrations: readonly string[];
}

export const FACE_LIVENESS_CONTRACT: FaceLivenessModuleContract = {
  moduleId: "face-liveness",
  apiPrefix: "/api/v1/verification",
  databaseTables: [
  "workforce.events",
  "workforce.requests"
],
  integrations: [
  "google-ml-kit",
  "aws-rekognition-stub",
  "photo-watermark"
],
};
