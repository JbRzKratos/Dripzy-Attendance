/**
 * Report export adapter contract for CSV, Excel (XLSX), and PDF generation.
 * Confidential exports must be gated behind backend RBAC authorization.
 */
export type ExportFormat = "csv" | "xlsx" | "pdf";

export interface ReportExportRequest {
  reportType:
    | "daily-attendance"
    | "monthly-attendance"
    | "working-hours"
    | "late-arrivals"
    | "absences"
    | "week-off-calendar"
    | "leave-report"
    | "advance-ledger"
    | "payroll-register"
    | "deductions"
    | "outstanding-salary"
    | "payslip";
  format: ExportFormat;
  fromDate: string;
  toDate: string;
  employeeId?: string;
}

export interface ReportExportContract {
  generate(request: ReportExportRequest): Promise<{
    filename: string;
    mimeType: string;
    blob: Blob;
  }>;
}
