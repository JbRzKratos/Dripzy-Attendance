# Local verification report

Tests use fictional people, generated credentials and isolated databases. Production data was not imported. Automated coverage is finite. A passing simulation only verifies the exercised behavior.

| Area | Execution and result |
| --- | --- |
| PostgreSQL and gateway | 26 Node test results passed, including grouped tests. See tests/*.test.ts. |
| Restart | A separate on-disk database reopened with its branch intact and no repeated migration. |
| Restore | A PGlite database dump was restored into a fresh instance. Employee, audit, event, correction, ledger, leave and request records matched. Storage bucket restoration is separate. |
| Admin web | TypeScript check and production web build passed. A Chrome walkthrough completed deferred setup, staff and shift setting edits, reload persistence, activation, salary validation, week-off approval, disbursement, part repayment, reload, sidebar navigation and 48 layout checks across all 12 sections at 320, 390, 768 and 1024 pixels. The live local server also rejected a cross-origin POST with HTTP 403. |
| Files | CSV and XLSX downloads contained the synthetic employee. The PDF signature was checked. A full print-layout review remains. |
| Android | Flutter analysis passed. Five Flutter tests passed for face count and size, lighting, neutral posture, movement thresholds and the blocked screen. Both flavors compiled with development signing. |
| Emulator | The Android 15 software emulator did not complete boot. No emulator installation or live camera success is claimed. |

The one-time Supabase installer was exercised on simulated Auth and Storage tables. Separate staging-preview smoke tests verified the signed-out screen, rejection of private keys and separation of the local build. No real Supabase project was used.

## Cases exercised

1. Incomplete and duplicate onboarding, invalid shift length, negative break, unknown roles, invalid dates, masked identity limits and negative salary.
2. Unprivileged database access, cross-branch denial, manager permission changes, personal staff data isolation, disabled staff, disabled or incorrect gateway and nonce replay.
3. Activation expiry and reuse, login throttling, session expiry and device mismatch. Synthetic gateway submissions for check-in and checkout, invalid JPEG types, corrupt input, tiny images, failed upload and duplicate actions.
4. Scheduled records, provisional absence, late grace boundaries, early and missing checkout, overnight assignment, invalid corrections, original evidence preservation and audit reasons.
5. Competing week-off approvals, conflicting leave, rescheduling, rejection, dispute review and swap approval. PGlite serializes queries, so this is not a production multi-connection load test.
6. Advance approval edits, non-disbursed exclusion, duplicate disbursement, installments, repayments, deductions and reversal on revision.
7. 28, 29, 30 and 31 day cycles, daily wages, overtime, paise rounding, partial employment, half day, missing policy, policy effective date, deduction ceiling, approval lock, separate payment confirmation and duplicate payment rejection.

## Reproduce from the project root

```powershell
npm.cmd run build
node --test --test-isolation=none tests/*.test.ts
node scripts/check-persistence.ts
node tests/browser.mjs
node tests/staging.mjs
```

Run `flutter analyze` and `flutter test` in mobile with the configured Flutter SDK. The browser script uses a temporary Chrome profile, separate in-memory database and port 5196. Screenshots and report samples are under .local. The active development dashboard is on port 5180.

## Live Supabase staging verification (dripzy-attendance-test)

- **Project**: `dripzy-attendance-test` (`hvghttkcloxlymujhtao`), Free tier, region `ap-south-1` (Mumbai), status `ACTIVE_HEALTHY`.
- **Database & storage**: All 8 migrations (`001_schema.sql`–`008_cloud.sql`) pushed via Supabase CLI 3.8.0. Both private buckets verified (`attendance`: `public=false`, 600 KB; `documents`: `public=false`, 5 MB).
- **RPC privilege isolation**: Verified live that `anon` and `authenticated` cannot execute `public.dripzy`, `public.consume_nonce`, `public.account_action`, or `workforce.core_v1`. Only `service_role` can execute the three public wrappers.
- **Edge Function security**: `workforce` deployed with `ADMIN_ORIGIN=http://127.0.0.1:5181`. Live checks returned HTTP `401` (no auth), `403` (bad `Origin`), `403` (bad gateway HMAC), `405` (`GET`), and `200` (`OPTIONS` preflight for `http://127.0.0.1:5181`).
- **Owner MFA & persistence**: Single confirmed Auth user bootstrapped as `owner` in `workforce.members`. Verified 1 verified TOTP MFA factor (`auth.mfa_factors`), branch `Dripzy_Kitchen` (Tiruvallur, `11:00–22:00`, headcount `7`, Wi-Fi `DRIPZY`), `Default` shift (`14:00–22:00`, `grace: 10`, `minimum: 2`, `break_min: null`, `cutoff: null`), and 2 audit entries persisted.
- **Not yet verified on cloud**: Signed gateway HMAC traffic from the cafe PC, staff photo upload + signed URL read from the private `attendance` bucket, manager permission scoping with a second Auth account, and physical Android tests against the live gateway.

## Live Cloudflare R2 verification (dripzy-attendance-test / dripzy-documents-test)

- **Buckets**: Both private R2 buckets created in `APAC` (Standard class): `dripzy-attendance-test` and `dripzy-documents-test`.
- **Edge Function integration**: Added zero-dependency SigV4 helper [r2.ts](file:///F:/Dripzy%20Attendance/supabase/functions/workforce/r2.ts), wired into `workforce` ([index.ts](file:///F:/Dripzy%20Attendance/supabase/functions/workforce/index.ts)), redeployed, and unit-tested ([r2.test.ts](file:///F:/Dripzy%20Attendance/tests/r2.test.ts) 1/1 passed).
- **Live R2 checks**:
  - New object `PUT` → HTTP `200`
  - Duplicate key `PUT` blocked by `If-None-Match: *` → HTTP `412`
  - Unauthenticated `GET` rejected → HTTP `400`
  - 60-second SigV4 presigned `GET` → HTTP `200`, `BYTES_MATCH: true`
  - Synthetic test object deleted cleanly after verification.
- **Security note**: Rotate the test R2 API token in Cloudflare before any pilot/live use, since the initial token was pasted into chat.

## Live physical Android end-to-end verification (2026-12-30)

- **Owner APK (`in.dripzy.workforce.owner`)**: Installed on physical device connected to `https://dripzy-workforce-test.dripzy-attendance.workers.dev` (Cloudflare HTTPS). Verified TOTP MFA (`aal2`), 24-hour session cooldown, and phone biometric/PIN unlock (`local_auth 3.0.4`).
- **Staff APK (`in.dripzy.workforce.staff`)**: Installed on physical device on test Wi-Fi `Airtel_KRATOS_5G` talking to the live HTTPS gateway on `192.168.1.19:8443` (debug-only test CA cert, gitignored).
- **Gateway + Edge Function fix**: Fixed error swallowing in `gateway/server.ts` and `supabase/functions/workforce/index.ts` so real safe errors (`Complete shift rules first`, `No open scheduled shift`, `Shift changed`) reach the Staff app instead of generic network errors. Verified HMAC signing and live nonce replay rejection (`HTTP 403`).
- **Selfie capture fix**: Calibrated natural thresholds in `mobile/lib/selfie.dart` (`Smile > 55%`, `Turn > 13°`; neutral frames still blocked) with Step 1/2 prompts, exact detected score/angle feedback, and manual-review fallback after 3 attempts. Clarified returning login label in `mobile/lib/staff.dart`.
- **Live check-in verified**: Employee `DZ1001` completed `Turn` challenge check-in (`event 6ae463e6-9550-493e-8814-16e0ad14f73b`, server UTC `2026-12-30 08:12:37.89604+00`). Watermarked JPEG confirmed inside private Cloudflare R2 bucket `dripzy-attendance-test` at **92,260 bytes** (exact match with `workforce.photos.bytes`), valid JPEG header (`FF D8 FF`). Audit trail recorded `setup`, `branch_settings`, `employee`, `invite`, `shift_settings`, `punch`, and `correct`.
- **Modular Astro foundation**: Converted frontend to Astro 7 + TypeScript + Tailwind v4 + React + `u1webcore@0.2.5` (previous React dashboard preserved in `legacy-dashboard/`). `astro build` built **27 pages** in **1.22s**; `u1webcore audit dist`: **0 errors**; **75/75 module unit tests** + **27/27 backend/gateway/R2 tests** passed; **5/5 Flutter tests** passed; `dist/` secret scan clean.

## Security & performance hardening sweep (2026-12-30)

- **Edge Function & R2**: Added `AbortSignal.timeout(10000)` to `r2PutObject`, early `Content-Length` `413` guard, strict `YYYY-MM-DD`/UUID upload path regex, and **server-side 24-hour MFA max-age check**. Redeployed and verified live (`No auth → 401`, `Bad origin → 403`, `GET → 405`, `Valid HMAC + fresh nonce → 200`, `Replay nonce → 403`, `Unauth malformed path → 401`).
- **Database `009_hardening.sql`**: Pushed to `dripzy-attendance-test`; verified `audit_immutable` trigger blocks `UPDATE`/`DELETE` on `workforce.audit` and `nonces_expires_idx` index exists with probabilistic batched cleanup. Wrapped Supabase role grants in `IF EXISTS` so both cloud Postgres and local PGlite pass. Bundled installer `deliverables/Dripzy-Supabase-Setup.sql` regenerated.
- **Gateway (`STAFF_WIFI=DRIPZY`)**: Switched login rate limit from global `code` to `(ip, code)` pair, added bounded Map caps (`MAX_SESSIONS=500`, `MAX_ATTEMPTS=2000`), restarted daemon with `STAFF_WIFI=DRIPZY`, verified live HTTPS ping `HTTP 200 {"wifi":"DRIPZY"}`.
- **Bun + Hono + Drizzle backend (`backend/`)**: Replaced placeholder auth with fail-closed `requireAuth` (`503` unconfigured, `401` missing/fake/expired MFA, `403` `aal1`), added per-IP rate limiter (`429`) and strict `actor.branch` query scoping. Verified **10/10 Bun tests** (`29 expect()` calls).
- **Web security & performance**: Added strict `Content-Security-Policy` to `public/_headers`, scrubbed private `/owner/`, `/staff/`, `/login/` `.md` files and entries from `sitemap-0.xml` & `llms.txt` (`scripts/postbuild-privacy.mjs`, `0` private `.md` files remaining), compressed `public/dripzy.png` (`883.3 KB → 18.8 KB`, **-97.9%**), paused 20s polling when tab is hidden in `legacy-dashboard/main.tsx`, fixed TS 7 `tsconfig.json` paths (`tsc --noEmit` 0 errors), and added `.github/workflows/ci.yml`.
- **Android hardening**: Added `FLAG_SECURE` to Owner flavor (`MainActivity.kt`) to block screenshots/recents previews of payroll/IDs, and removed `assets/debug_ca.crt` from shared `mobile/pubspec.yaml`.
- **Full test totals**: **117 / 117 passed** — `27` Node backend/gateway/R2 + `75` Astro module + `10` Bun/Hono/Drizzle + `5` Flutter (`flutter analyze`: 0 issues; `tsc --noEmit`: 0 errors).

## Open verification and implementation work

- **Next APK update (`v1.0.2+3`)**: Add `url_launcher` so tapping the in-app **Update available** banner opens the HTTPS download URL directly in Chrome (1 tap instead of Copy & Paste). Also bake in the final cafe PC `GATEWAY_URL` (`https://<lan-host>:8443`) for `Dripzy-Staff-Release.apk` once configured.

- Physical Android camera, ML Kit model initialization, spoof resistance, poor light, accessibility, disconnect timing, backgrounding and a real cafe network need testing. The synthetic JPEG gateway test exercises storage and watermarking with a simulated client. The gateway does not independently detect faces. A modified client can misrepresent the movement result.
- The Supabase Edge Function, deployed MFA, direct cloud access denial, signed URLs, certificate chain, private bucket quotas, actual Cloudflare installation and remote owner access were not exercised in this local run.
- Full employee profile photo and document handling, downloadable staff payslips, bank disbursement fields, complete notification scheduling, automated evidence retention, position-specific coverage rules and production-grade backup automation remain unfinished. A swap currently changes the requesting employee's assignment only.
- Legal payroll rules, individual overrides, mid-cycle changes, payment revisions, reconciliation under outages, protected production signing, load testing and full security review remain release gates. See payroll.md for calculation limits. No production rollout or paid subscription was started.



