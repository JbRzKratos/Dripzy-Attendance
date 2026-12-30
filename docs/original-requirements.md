# Original Dripzy product requirements

This is the initial brief. Follow the later decisions in ANTIGRAVITY.md when they differ. Continue the existing implementation.

Act as a senior full-stack software architect, Flutter developer, database architect, cybersecurity engineer, UI/UX designer and payroll management specialist.

Your task is to design and build a complete, production-oriented, cloud-synchronized attendance, employee management, shift scheduling and payroll management system for a cafe named **DRIPZY**.

## 1. PROJECT OBJECTIVE

Build a completely new application from scratch.

If a previous Dripzy application exists, identify it and obtain confirmation of the exact project before removing or replacing it. Preserve the original Dripzy logo and brand assets. Do not reuse obsolete application code or production data without authorization.

Use the original Dripzy logo, typography and brand colour palette throughout the application. If these assets are unavailable, ask the project owner to provide them instead of inventing a different brand identity.

The system must be functional, not merely a UI prototype.

Dripzy is a seven-day working cafe. The cafe operates every day, including weekends. Employee week offs are rotational, not business-wide closing days.

## 2. APPLICATION PLATFORMS

Build three connected products:

- Dripzy Staff — Android APK.
- Dripzy Owner — Android APK.
- Dripzy Admin — responsive desktop and mobile web dashboard, installable on Windows as a PWA.

All applications must communicate with a single cloud backend and synchronize information automatically.

## 3. FREE-FIRST TECHNOLOGY STACK

Use free and open-source technologies wherever possible.

- Mobile: Flutter and native Android integration where required.
- Web: React and TypeScript.
- Database: Supabase PostgreSQL.
- Authentication: Supabase Auth.
- Photo storage: Supabase Storage private buckets.
- Synchronization: Supabase Realtime or secure server-mediated updates.
- Backend: Supabase Edge Functions and PostgreSQL functions.
- Face detection: Google ML Kit.
- Web hosting: Cloudflare Pages.
- Network verification: an on-premises gateway running on an existing cafe PC.
- Version control: Private GitHub repository.

Use free-tier services initially. Do not activate paid subscriptions or paid APIs without explicit owner approval.

Design the architecture so storage, cloud plans, authentication and liveness detection providers can be upgraded without rebuilding the application.

## 4. USER ROLES

Implement secure role-based access control for:

**Super Admin / Owner**

- Complete system access.
- Add, edit, deactivate and manage staff.
- Configure payroll policies.
- Manage shifts, attendance, week offs and leaves.
- Approve salary advances.
- Access reports and payroll.
- Access the system from anywhere.

**Manager / Admin**

- Configurable permissions granted by the owner.
- Manage daily attendance and scheduling.
- Review requests and correct attendance where authorized.
- No unrestricted access to confidential salary or identity information unless the owner grants it.

**Employee**

- Access only personal information.
- Check in and check out.
- Request week offs and leave.
- Request salary advances.
- View personal attendance, shift schedule, approved deductions and salary.
- No access to other employees' data.
- No access outside the authorized Dripzy Wi-Fi network.

All authorization must be enforced by the backend, not merely by hiding interface elements.

## 5. MANDATORY INITIAL ADMIN SETUP

On the owner's first login, display a compulsory business setup wizard.

Before any salary calculation is performed, collect and validate all relevant information.

### Business information

- Cafe name.
- Branch name and address.
- Business time zone.
- Currency.
- Number of employees.
- Operating hours.
- Authorized Wi-Fi network configuration.

### Working policies

- Shift names.
- Shift start and end times.
- Required daily working hours.
- Break duration.
- Weekly working hours.
- Late arrival grace period.
- Early checkout rules.
- Minimum hours for a full working day.
- Half-day attendance rules.
- Overnight shift handling.
- Overtime eligibility and calculation method.

### Payroll policies

- Monthly or daily salary structure.
- Salary cycle start and end dates.
- Salary credit date.
- Daily wage calculation method.
- Salary divisor: calendar days, scheduled working days, fixed divisor or another approved lawful method.
- Joining and resignation proration method.
- Treatment of rotational week offs.
- Treatment of approved and unapproved leave.
- Absent-day deduction method.
- Half-day deduction method.
- Advance repayment policy.
- Allowances and bonuses.
- Salary rounding rules.
- Applicable statutory contributions and deductions.
- Applicable mandatory leave and holiday entitlements.

The system must not assume a 30-day salary divisor, unpaid week offs, or any other deduction policy without administrator confirmation.

Require the owner to review and confirm every payroll policy. Block payroll finalization whenever mandatory information is missing or inconsistent.

Version policy changes by effective date so historical payroll remains accurate.

## 6. EMPLOYEE MASTER DATABASE

Allow authorized administrators to add and manage employees with:

- Automatically generated employee ID.
- Full name.
- Profile photograph.
- Phone number.
- Optional email address.
- Date of joining.
- Job position.
- Department.
- Employment type.
- Assigned branch.
- Assigned shift.
- Monthly or daily salary.
- Applicable allowances.
- Emergency contact.
- Address where necessary.
- Active, inactive or resigned status.
- Identity verification type and status.
- Masked Aadhaar details where lawfully necessary.
- Bank details where required for salary disbursement.
- Individual payroll policy overrides where authorized.

Support employee creation and secure account activation without mandatory paid SMS services.

Allow employees to authenticate with a staff ID and password through a secure authentication workflow.

Never display or store plaintext passwords.

Do not collect full Aadhaar numbers or Aadhaar documents by default. Support alternative identity documents and collect only information necessary for lawful verification.

## 7. STAFF MOBILE APPLICATION

Create a simple, user-friendly application focused on essential staff functions.

The home screen must display:

- Employee name and photo.
- Current date and time.
- Assigned shift.
- Wi-Fi connection verification status.
- Current attendance status.
- Large Check In button.
- Large Check Out button.

Additional navigation:

- My Attendance.
- My Shifts.
- Request Week Off.
- Request Leave.
- Salary Advance Request.
- My Salary.
- Notifications.
- Profile.

Employees cannot directly modify approved attendance, salary, leave or deductions.

## 8. PHOTO-VERIFIED ATTENDANCE

Make a live selfie compulsory for both check-in and check-out.

Requirements:

- Open the front-facing camera inside the application.
- Disable gallery uploads and selection of previously captured images for attendance.
- Detect exactly one visible face.
- Require adequate lighting and image quality.
- Use Google ML Kit for free face detection.
- Support a randomized blink, smile or head-turn challenge.
- Treat this challenge as basic anti-spoof screening, not certified liveness verification.
- Provide a manual review workflow for failed or suspicious captures.
- Allow accessible verification alternatives approved by an administrator.
- Prevent duplicate submissions and repeated check-ins.
- Obtain timestamps from the backend server.
- Store timestamps in UTC and display them in Asia/Kolkata time for Dripzy.
- Watermark each submitted attendance photograph using trusted server-side processing.
- Store photo evidence in a private cloud bucket.
- Save the photograph and corresponding attendance event together reliably.
- Never claim face verification is complete when only a face has been detected.

The photo watermark should contain:

- DRIPZY.
- Employee ID.
- Employee name.
- Check In or Check Out.
- Date.
- Time.
- Branch.

The owner must be able to view both attendance photos by selecting an employee's attendance record.

Include verification provider abstraction to support advanced paid liveness detection in the future without redesigning the app.

Do not base salary deductions solely on automated face detection failures.

## 9. EMPLOYEE WI-FI RESTRICTION

Restrict the entire staff application to the authorized Dripzy network.

This restriction applies to:

- Login.
- Attendance.
- Salary viewing.
- Leave requests.
- Week-off requests.
- Advance requests.
- Other employee functions.

Implement a secure local network gateway that is accessible only from the authorized cafe network.

Use Wi-Fi network identifiers as an additional client-side check, not as the sole security mechanism.

Ensure employee data requests are authenticated through the gateway using secure, server-validated credentials. Prevent direct access to employee APIs, database tables and storage outside the gateway.

Use HTTPS, device/session checks, short-lived credentials, replay protection and proper network configuration.

Immediately block employee access when the required network connection is lost.

Show the message:

“Please connect to the authorized DRIPZY Wi-Fi network to access the staff application.”

Do not permit offline attendance or retrospective submissions by employees.

Owner and authorized administrators must be able to access their applications remotely from any internet connection.

## 10. ATTENDANCE MANAGEMENT

Provide a complete attendance dashboard for the owner.

Support statuses:

- Present.
- Absent.
- Scheduled.
- Late.
- Early Checkout.
- Half Day.
- Week Off.
- Approved Leave.
- Unplanned Leave.
- Pending Verification.
- Missing Check Out.
- Manual Attendance.

Automatically create expected attendance records from the employee shift schedule.

After the configured shift cutoff, mark employees with no valid attendance as provisional absences, provided they do not have an approved week off or leave.

Reconcile final absences before payroll.

Missing checkout, network outages and failed verification must be flagged for review rather than automatically becoming full-day absences.

Allow authorized administrators to:

- Manually record check-in and check-out.
- Change attendance status.
- Correct incorrect times.
- Enter a reason for the correction.
- View original attendance evidence.
- Approve pending verification.
- Review attendance disputes.

Preserve original records and record all corrections in an audit log.

## 11. SHIFT AND ROTATIONAL WEEK-OFF MANAGEMENT

The cafe operates seven days a week.

Implement:

- Morning, evening and custom shifts.
- Individual employee shift assignments.
- Weekly and monthly roster calendars.
- Rotational week offs.
- Different week-off days for different employees.
- Shift swaps with approval.
- Multiple employees across different shifts.
- Minimum staffing requirements by shift and position.
- Warnings for understaffed dates.
- Warnings when legal working-hour and rest requirements may be breached.

Employees can request a specific week-off date.

The owner can approve, reject, reschedule or assign week offs directly without requiring an employee request.

Approved week offs must not be counted as unauthorized absence.

Their payroll treatment must follow the legally valid and administrator-approved policy.

## 12. LEAVE MANAGEMENT

Create separate workflows for planned and unplanned leave.

Employees must provide:

- Leave date or date range.
- Leave type.
- Compulsory reason.
- Optional supporting documentation where necessary.

The owner can:

- Approve leave.
- Reject leave.
- Edit leave dates.
- Manually assign leave.
- Convert absence into approved leave.
- Review leave history.

The client intends to use rotational week offs and generally unpaid additional leave, with no discretionary paid leave or PF where legally exempt.

However, do not hardcode blanket exclusions of legally required paid leave, holidays, weekly rest, PF, ESI or other statutory obligations.

Include configurable, legally compliant payroll and leave settings.

## 13. SALARY ADVANCE MANAGEMENT

Allow employees to request salary advances.

Fields:

- Requested amount.
- Request date.
- Reason.
- Proposed deduction month.
- Repayment preference.
- Approval status.

The owner can:

- Approve or reject advances.
- Edit the requested amount before disbursement.
- Manually record an advance.
- Set repayment amount and installments.
- Record the actual disbursement date.
- View outstanding advance balances.
- Record authorized adjustments and repayments.

Deduct only approved and actually disbursed advances according to their repayment schedule and applicable deduction limits.

Prevent duplicate deductions.

Maintain a complete advance transaction ledger and preserve records of edits.

Display outstanding advances and already deducted amounts to the owner and employee.

## 14. AUTOMATIC PAYROLL SYSTEM

Implement a server-side payroll calculation engine.

Salary must be calculated using the approved payroll policy, individual salary, employment dates, attendance, leave records, week offs, overtime, allowances, advances and applicable statutory deductions.

Calculate:

- Contractual salary.
- Pay period days.
- Scheduled working days.
- Present days.
- Approved week offs.
- Approved paid leave where applicable.
- Unpaid leave.
- Absent days.
- Half days.
- Overtime hours.
- Attendance deductions.
- Approved advance deductions.
- Statutory deductions where applicable.
- Other lawful adjustments.
- Final net salary.

General calculation structure:

Net salary = Earned base salary + Eligible overtime + Allowances + Bonuses − Attendance deductions not already included in earned salary − Advance repayments − Applicable statutory and other permitted deductions.

Prevent double deduction of absences or unpaid leave.

Do not calculate negative salary payouts automatically. Flag exceptional balances for manual review and lawful carry-forward handling.

Create three payroll stages:

- Draft / Estimated.
- Reviewed / Approved.
- Paid.

The owner can view and verify the full calculation before finalizing payroll.

After finalization, lock the payroll period. Any correction must create an authorized revision with a detailed audit trail.

Employees can view:

- Base salary.
- Attendance summary.
- Week offs.
- Leave-related deductions.
- Advance deductions.
- Additional earnings.
- Estimated salary.
- Final approved salary.
- Payment status.
- Downloadable payslip.

Do not treat payroll approval as proof of payment. Require separate payment confirmation.

## 15. OWNER WEB DASHBOARD

Design a professional, responsive ERP-style dashboard.

Main navigation:

- Dashboard.
- Employee Management.
- Live Attendance.
- Attendance Verification.
- Shift Management.
- Weekly Roster.
- Week-Off Requests.
- Leave Management.
- Salary Advances.
- Payroll.
- Payslips.
- Reports.
- Notifications.
- Audit Logs.
- Settings.

Dashboard summary:

- Total active employees.
- Employees present today.
- Employees absent today.
- Employees currently working.
- Employees on week off.
- Employees on leave.
- Pending attendance verification.
- Pending approvals.
- Total outstanding advances.
- Estimated monthly payroll.
- Approved payroll.
- Paid and unpaid salary.

Provide charts, searchable tables, date filters, employee filters, branch filters and status filters.

Use the same Dripzy branding across PC and mobile.

## 16. DATABASE ARCHITECTURE

Create a properly normalized PostgreSQL database with tables for:

- Organizations.
- Branches.
- Users and roles.
- Employees.
- Employee identity verification.
- Employee salary history.
- Shifts.
- Shift assignments.
- Attendance events.
- Daily attendance summaries.
- Attendance photo metadata.
- Attendance corrections.
- Network gateway configuration.
- Week-off requests.
- Approved week offs.
- Leave requests.
- Leave policies.
- Salary advances.
- Advance transaction ledger.
- Payroll policies and policy versions.
- Payroll periods.
- Payroll calculations.
- Payroll line items.
- Salary payments.
- Notifications.
- Audit logs.

Implement foreign keys, unique constraints, indexes, transactions, migrations and row-level security.

Use accurate decimal or integer-paise currency calculations instead of floating-point monetary calculations.

Never allow unauthorized employee access to another employee's records.

## 17. CLOUD PHOTO STORAGE

Use Supabase private storage buckets for attendance images and other authorized employee documents.

Separate attendance photos from confidential documents.

Use compressed JPEG or WebP images, targeting approximately 150–250 KB per attendance photograph while maintaining adequate evidence quality.

Organize attendance photos using employee ID, date and attendance event ID.

Implement:

- Private access.
- Short-lived signed URLs where appropriate.
- Secure uploads.
- File type and size validation.
- Duplicate prevention.
- Configurable retention policies.
- Storage usage dashboard.
- Storage limit warnings.
- Authorized export and backup procedures.

Do not make attendance photographs publicly accessible.

Preserve payroll and necessary attendance records when photographs reach the end of their lawful retention period.

## 18. NOTIFICATIONS

Implement free in-app notifications for:

- Successful check-in or check-out.
- Missing checkout.
- Pending attendance verification.
- Week-off request.
- Week-off approval or rejection.
- Leave approval or rejection.
- Salary advance approval or rejection.
- Shift assignment changes.
- Salary finalization.
- Salary payment confirmation.
- Storage limit warnings.

Do not require paid SMS, WhatsApp or email notification services.

Make notifications upgradeable in later versions.

## 19. REPORTS AND EXPORTS

Support:

- Daily attendance report.
- Monthly attendance report.
- Employee attendance history.
- Working hours report.
- Late arrival report.
- Absence report.
- Week-off calendar.
- Leave report.
- Salary advance ledger.
- Monthly payroll register.
- Salary deduction report.
- Outstanding salary report.
- Employee payslips.

Support Excel, CSV and PDF exports.

Restrict exports containing confidential information to explicitly authorized users.

## 20. SECURITY, PRIVACY AND COMPLIANCE

Implement:

- Role-based access.
- Owner MFA.
- Secure password management.
- Database row-level security.
- TLS encryption.
- Private photo storage.
- Secure backend secrets.
- Login rate limiting.
- Session expiration.
- Employee account deactivation.
- Tamper-resistant audit logs.
- Backup and restore procedures.
- Documented personal data retention.
- Privacy notices and appropriate lawful processing requirements.
- Masking of sensitive identity information.
- Human review and attendance correction mechanisms.

Collect only the minimum personal information necessary for employment management.

Never embed Supabase service-role keys, database passwords or other privileged credentials in the Android or web application.

Ensure applicable Indian and local employment requirements are accommodated before activating payroll.

## 21. UI/UX DESIGN

Build a clean, modern, premium interface using the original Dripzy branding.

Requirements:

- Consistent brand colours and logo.
- Professional desktop sidebar.
- Mobile-friendly bottom navigation.
- Large staff attendance buttons.
- Clear status colours.
- Light and dark mode where practical.
- Responsive layouts.
- Readable typography.
- Minimal clutter.
- Accessible colour contrast.
- Loading, empty and error states.
- English language by default, with support for Tamil in a future release.

Do not use dummy employee records in the production environment.

Support isolated test data only in development and testing environments.

## 22. TESTING REQUIREMENTS

Test all critical scenarios, including:

- Employee check-in and checkout.
- Attendance with no face detected.
- Photograph spoofing attempts.
- Duplicate attendance.
- Fake Wi-Fi names and unauthorized networks.
- Direct unauthorized database and API access.
- Employee disconnecting from Dripzy Wi-Fi.
- Owner accessing the app remotely.
- Missing checkout.
- Network failure during photo upload.
- Approved rotational week offs.
- Unplanned leave.
- Manual attendance correction.
- Overnight shifts.
- Different month lengths and leap years.
- Employees joining or leaving mid-month.
- Multiple salary advances and installments.
- Prevention of duplicate deductions.
- Salary policy changes.
- Payroll finalization.
- Locked payroll corrections.
- Storage quota exhaustion.
- Backup restoration.

Do not claim functionality is working without implementing and testing it.

## 23. FINAL DELIVERABLES

Deliver:

1. Complete source code.
2. Signed Android Staff APK.
3. Signed Android Owner APK.
4. Responsive desktop and mobile web dashboard.
5. Installable Windows PWA.
6. Supabase database schema and migrations.
7. Database and storage access policies.
8. Backend functions.
9. Wi-Fi gateway software and installation guide.
10. Environment variable template.
11. Deployment guide.
12. Owner and employee user manuals.
13. Payroll calculation documentation.
14. Privacy and security configuration checklist.
15. Automated test suite.
16. Free-tier usage monitoring and future upgrade plan.

Use separate development and production environments.

Before coding, inspect the existing brand assets, identify any missing client requirements, and present a complete implementation plan.

Before enabling payroll, collect and confirm every required salary and attendance policy from the owner.

Prioritize real functionality, accuracy, data security, maintainability, free-tier operation and future scalability.

Build Dripzy as a complete workforce management system, not merely an attendance tracker.
