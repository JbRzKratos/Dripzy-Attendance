# Payroll test guide

**Do not pay employees from this preview.** The owner must approve each business policy and get the applicable employment requirements reviewed before live use. The form collects rules and manual adjustments. It does not determine statutory eligibility, holidays or contribution rates.

1. Set a dated base salary and allowance for a test employee under **Employees → Salary**. Use whole rupees or up to two decimal places. Values are stored as integer paise.
2. In **Settings → New policy**, choose the effective date and cycle start day. The supported range for start day is 1–28. A cycle ends the day before the corresponding date in the next month. Supply the credit day independently. Enter minute thresholds, weekly and rest hours, absence and leave treatment, overtime rate, proration, deductions, rounding, entitlements and contribution rules explicitly. If a choice does not fit the business, stop and request a policy extension.
3. Allocate all dates in the cycle and review missing, early, provisional or disputed days. The owner decides whether leave is paid. A failed camera check is a review case. There is no automatic face-based deduction.
4. In **Payroll**, estimate a fully reconciled period using explicit per-employee bonus, statutory and other deductions in rupees. Do not treat a blank field as zero. Review the calculation details.
5. Approve only a closed period. Final approval posts advance deductions and locks corrections. To change the latest approved unpaid cycle, use **Revise** with a reason. This reverses the advance posting and preserves the previous period. Recalculate before approving again.
6. Use **Confirm paid** only after actually paying everyone in the period. A payment reference is mandatory. Payment is recorded for the entire period. Partial payments and revisions to paid cycles require further development.
7. Under **Payslips**, verify stage and total before exporting a PDF. The staff preview shows figures but does not yet download a payslip.

## Current arithmetic

- Calendar proration multiplies monthly base by employed calendar days divided by actual cycle days. Daily pay starts from daily rate times employed dates. These gross bases include days subject to subsequent deductions.
- Monthly day rate uses the confirmed calendar, fixed or scheduled divisor. Scheduled days count assigned employed dates excluding approved week offs. Daily pay uses the contracted daily rate.
- Confirmed unpaid days, absence, unpaid week offs and half days are charged once. The owner must classify partial days and review short shifts. Overtime uses working minutes above the configured daily minutes, the day rate divided by required minutes and the approved percentage. The configured break is subtracted from elapsed time.
- Add the cycle allowance, bonus and eligible overtime. Subtract the attendance charge, manual statutory and other deductions and due installments. An installment is limited to the outstanding balance. Pending or undisbursed advances contribute zero. The system blocks negative pay and deductions over the configured cap rather than inventing a carry-forward.
- The implementation rounds monetary components to paise and optionally rounds the final result to rupees. Policy versions and salary changes inside a pay period require review. Split cycles, individual overrides, legal rule automation, holiday calculation and leave accrual are not implemented.
- The draft engine requires all employment dates to be reconciled. It is not a running projection of the rest of the current month. Summary monetary cards aggregate non-superseded records by stage. Report monetary data is in paise except where the output says INR.
