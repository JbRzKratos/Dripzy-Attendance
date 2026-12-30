/**
 * Server-side attendance photo watermark contract.
 * Watermarks must be rendered on the trusted backend/gateway using server timestamps (IST).
 */
export interface WatermarkPayload {
  brandName: "DRIPZY";
  employeeCode: string;
  employeeName: string;
  eventKind: "In" | "Out";
  serverTimestampUtc: string;
  displayTimezone: "Asia/Kolkata";
  branchName: string;
}

export interface WatermarkServiceContract {
  applyWatermark(
    jpegBase64: string,
    payload: WatermarkPayload,
  ): Promise<{ bytes: Uint8Array; sizeBytes: number; contentType: "image/jpeg" }>;
}
