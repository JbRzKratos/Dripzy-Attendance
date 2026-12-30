export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateSalaryAdvancesPayload(payload: unknown): ValidationResult {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      valid: false,
      errors: ["Expected a structured JSON object payload."],
    };
  }
  return { valid: true, errors: [] };
}
