# Dripzy Workforce

Local development preview for Dripzy_Kitchen, Tiruvallur, Tamil Nadu. The owner dashboard uses React, TypeScript and an embedded PostgreSQL database through PGlite. The two Android flavors use Flutter. The owner flavor opens the same dashboard in an Android WebView. Staff uses the camera and a separate HTTPS gateway.

## First run on this PC

1. Open **Start Dripzy.cmd** in this folder. If the server is already running, open http://127.0.0.1:5180 instead. The launcher reopens a running workspace.
2. Use sample records only. This development server binds to loopback and supplies a development owner without a password. Anyone with access to this PC could view the records. Never port-forward, expose or tunnel this server.
3. Confirm the branch address. The staff estimate can be left empty. Edit it later in **Settings → Edit staffing**. It never limits hiring.
4. Confirm the single **Default** shift, 14:00 to 22:00. You can leave break, late grace, checkout window and minimum staff blank. Set the three minute values under **Settings → Edit rules** before using attendance. Zero is an explicit value. Managers need the Edit staffing and shift rules permission.
5. Check the Wi-Fi name **DRIPZY** and review the form before creating the workspace. The Wi-Fi password is never required.
6. Open **Employees → Add employee**. Try a fictitious name and phone. The new ID starts with DZ. Review the initial roster, then assign a shift to a date range in **Roster**. The initial shift allocation covers up to 31 previous days and the next 30 days from creation, subject to the joining date. Extend it as needed.
7. Under **Requests**, enter a week off or leave, then approve or reject it. Use **Attendance → Review** to correct a day. The database retains the original record and the reason. Check **Audit log** afterward.
8. Try **Advances** with sample amounts. Approve in **Requests**, then record disbursement in **Advances**. Approval alone creates no deduction. Verify balances and repayments in the ledger.
9. Use **Reports** to download CSV, Excel or PDF. Keep payroll locked while policies are undecided. Read [payroll notes](docs/payroll.md) before testing it.
10. Close the server with Ctrl+C in its terminal. Local data stays in the ignored .local folder. Browser storage is not the database.

For a new development checkout, install Node 24, run `npm ci`, `npm run build`, then `npm run dev`. The launcher assumes dependencies are installed. The development server serves the compiled dist folder. Rebuild after changing the React code. The manifest and service worker support installing via the browser's install option. A running server is required even when installed.

## What to read next

- [Set up the Supabase test project](docs/supabase.md)

- [Android preview and staff instructions](docs/android.md)
- [Gateway and deployment checklist](docs/deployment.md)
- [Pay rules and review limits](docs/payroll.md)
- [Test coverage and unresolved checks](docs/testing.md)

Original logo files came from the owner's Dripzy_FinalOut export. The gold tones follow the supplied logo. Inter is a temporary interface font because no separate corporate text typeface was identified. The earlier attendance app and its data, keys and installed packages are separate from this project.

