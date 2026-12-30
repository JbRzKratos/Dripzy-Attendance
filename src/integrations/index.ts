export * from "./face-verification.ts";
export * from "./storage.ts";
export * from "./watermark.ts";
export * from "./reconciliation.ts";
export * from "./payroll-policy.ts";
export * from "./reports.ts";

export interface IntegrationDescriptor {
  id: string;
  name: string;
  category: string;
  tier: "free" | "paid-optional";
  status: "active" | "ready" | "inactive-stub";
  notes: string;
}

export const INTEGRATION_REGISTRY: IntegrationDescriptor[] = [
  {
    id: "supabase-auth",
    name: "Supabase Auth & TOTP MFA",
    category: "Authentication",
    tier: "free",
    status: "active",
    notes: "Owner AAL2 MFA enforced on backend; 24-hour session cooldown.",
  },
  {
    id: "cloudflare-r2",
    name: "Cloudflare R2 Private Storage",
    category: "Cloud Storage",
    tier: "free",
    status: "active",
    notes: "10 GB free APAC private buckets with 60s SigV4 presigned URLs.",
  },
  {
    id: "storage-private",
    name: "Supabase Private Storage Fallback",
    category: "Cloud Storage",
    tier: "free",
    status: "ready",
    notes: "Automatic fallback when R2 secrets are not configured.",
  },
  {
    id: "google-ml-kit",
    name: "Google ML Kit Face Detection",
    category: "Verification",
    tier: "free",
    status: "ready",
    notes: "On-device face detection & movement prompt (not certified liveness).",
  },
  {
    id: "aws-rekognition-stub",
    name: "AWS Rekognition Face Liveness",
    category: "Verification",
    tier: "paid-optional",
    status: "inactive-stub",
    notes: "Interface only. Disabled until owner approves paid cloud usage.",
  },
  {
    id: "photo-watermark",
    name: "Server-Side Watermark Service",
    category: "Attendance Evidence",
    tier: "free",
    status: "ready",
    notes: "Sharp/SVG IST watermark applied on the trusted cafe gateway.",
  },
  {
    id: "cafe-gateway",
    name: "On-Premises DRIPZY Wi-Fi Gateway",
    category: "Network Security",
    tier: "free",
    status: "ready",
    notes: "HTTPS + HMAC-SHA256 + nonce replay protection + LAN subnet lock.",
  },
  {
    id: "attendance-reconciliation",
    name: "Automated Attendance Reconciliation",
    category: "Attendance",
    tier: "free",
    status: "ready",
    notes: "Scheduled shifts, provisional absence, and human review workflow.",
  },
  {
    id: "payroll-policy",
    name: "Versioned Payroll Policy Engine",
    category: "Payroll",
    tier: "free",
    status: "ready",
    notes: "Integer-paise contract; locked until owner confirms every rule.",
  },
  {
    id: "reports-export",
    name: "CSV / Excel (XLSX) / PDF Exports",
    category: "Reports",
    tier: "free",
    status: "ready",
    notes: "Adapter contract ready; backend RBAC required for sensitive exports.",
  },
];
