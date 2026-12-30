/**
 * Provider-agnostic face detection & liveness verification contract.
 * Free default: Google ML Kit (on-device screening, NOT certified liveness).
 * Future paid upgrade stub: AWS Rekognition Face Liveness (DISABLED — requires owner approval).
 */
export type FaceVerificationProviderId =
  | "google-ml-kit"
  | "aws-rekognition-liveness";

export interface FaceVerificationRequest {
  employeeCode: string;
  challengeType: "smile" | "head-turn" | "blink";
  imageBytesBase64: string;
}

export interface FaceVerificationResult {
  provider: FaceVerificationProviderId;
  faceCount: number;
  passedScreening: boolean;
  certifiedLiveness: boolean;
  requiresManualReview: boolean;
  reason?: string;
}

export interface FaceVerificationProvider {
  readonly id: FaceVerificationProviderId;
  readonly isPaid: boolean;
  readonly enabled: boolean;
  verify(request: FaceVerificationRequest): Promise<FaceVerificationResult>;
}

export const GOOGLE_ML_KIT_CONTRACT: Omit<FaceVerificationProvider, "verify"> = {
  id: "google-ml-kit",
  isPaid: false,
  enabled: true,
};

export const AWS_REKOGNITION_STUB_CONTRACT: Omit<
  FaceVerificationProvider,
  "verify"
> = {
  id: "aws-rekognition-liveness",
  isPaid: true,
  enabled: false,
};
