/**
 * Administrator-approved versioned payroll policy contract.
 * Never assume salary divisors, paid/unpaid week offs, or statutory deductions.
 * Payroll finalization MUST remain blocked until the owner confirms every field.
 */
export interface PayrollPolicyDraft {
  effectiveFrom: string;
  cycleStartDay: number;
  creditDay: number;
  monthlyDivisorMethod: "calendar" | "scheduled" | "fixed" | null;
  fixedDivisorDays: number | null;
  rotationalWeekOffTreatment: "paid" | "unpaid" | null;
  approvedLeaveTreatment: "paid" | "unpaid" | null;
  overtimeMethod: "none" | "daily" | null;
  overtimeRatePercent: number | null;
  maxDeductionPercent: number | null;
  roundingMode: "paise" | "rupee" | null;
  statutoryRulesNote: string;
  holidayRulesNote: string;
  confirmedByOwnerAt: string | null;
}

export function isPolicyConfirmed(policy: PayrollPolicyDraft): boolean {
  return Boolean(
    policy.confirmedByOwnerAt &&
      policy.monthlyDivisorMethod &&
      policy.rotationalWeekOffTreatment &&
      policy.approvedLeaveTreatment &&
      policy.overtimeMethod &&
      policy.roundingMode,
  );
}
