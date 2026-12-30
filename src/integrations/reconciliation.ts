/**
 * Automated attendance reconciliation contract.
 * Converts scheduled shift assignments + verified check-in/out events +
 * approved week offs/leaves into daily summaries without silently penalizing
 * failed verification or missing checkouts.
 */
export type ReconciliationStatus =
  | "Scheduled"
  | "Present"
  | "Late"
  | "Early Checkout"
  | "Half Day"
  | "Missing Check Out"
  | "Pending Verification"
  | "Week Off"
  | "Approved Leave"
  | "Unplanned Leave"
  | "Absent"
  | "Manual Attendance";

export interface ReconciliationResult {
  employeeId: string;
  date: string;
  status: ReconciliationStatus;
  workedMinutes: number;
  requiresOwnerReview: boolean;
  notes?: string;
}

export interface ReconciliationContract {
  reconcileDateRange(
    branchId: string,
    fromDate: string,
    toDate: string,
  ): Promise<ReconciliationResult[]>;
}
