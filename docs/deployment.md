# Deployment and privacy checklist

This version runs locally. No cloud service, GitHub remote, payment plan or production bucket has been created. Development and production must have different projects, credentials, storage and owner accounts. Use synthetic data in staging.

## Stage 1 · business decisions

1. Confirm the full address, exact headcount, break, grace, late checkout window and minimum staff for the single default 14:00–22:00 shift. The cafe opens every day. Assign individual rest days.
2. Review the [payroll checklist](payroll.md). Do not activate real pay processing while any required entitlement, statutory amount or treatment is uncertain.
3. Identify who can see salary, employee identity information and attendance images. Choose the people allowed to correct punches, approve leave and manage the schedule.
4. Decide what staff should be told about photo collection, purpose, who can review it, correction rights, alternatives and how long each record is kept. Have the applicable privacy and employment requirements checked before using real records. Do not upload complete government IDs or bank documents to this build.

## Stage 2 · isolated cloud staging

For the first browser test follow [the dashboard setup](supabase.md). The manual migration instructions below are an alternative deployment path for a separate empty project. Do not apply both to one project.

1. On a new staging Supabase project, use an owner-controlled email, disable public signup, enable TOTP and configure authentication throttling. Keep passwords, recovery codes and privileged tokens out of this repository and chat.
2. Review and apply the SQL files under supabase/migrations in numerical order to an empty project. The local runner skips the two cloud-only files. Business tables are in workforce with RLS, no general client policies and no public grants to business functions. Only the service role should invoke privileged RPCs. Keep workforce out of exposed schemas. Confirm private storage access with a non-admin account.
3. Create the first owner through Supabase Auth and insert its actual UUID using the restricted SQL editor. The bootstrap statement is `insert into workforce.members(uid,role) values ('<owner-auth-uuid>','owner');`. Do not use a development owner UUID. On first browser login, enroll the authenticator, verify a code and complete setup. To add a manager, provision a separate Auth account and grant only reviewed permissions in Settings.
4. Deploy supabase/functions/workforce. The included function config leaves platform JWT verification to application code so the gateway can send a signed request. The handler validates Auth users and AAL2 for administration and checks a registered gateway ID, signed body, timestamp and single-use nonce for gateway requests. Set ADMIN_ORIGIN to the exact HTTPS site origin, without a trailing slash. Keep the Supabase service key in function secrets only. Independently verify the function, error paths and role access in staging.
5. Build the web app with only VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY configured. Publish only dist on a staging HTTPS host. Do not deploy scripts/dev.ts, the .local folder or any credentials. The dashboard polls every 20 seconds. Remote offline attendance is unsupported.
6. Complete the gateway installation and physical tests below. Verify confidential file access, backup restoration and staff notices. Create a separate live project only after the outstanding tests and release checklist pass. Set usage alerts using the provider's actual dashboard. The app's byte counter covers attendance metadata only and is not an account quota monitor.

## Stage 3 · cafe PC

1. Use a Windows PC that stays awake during shifts. Connect it to the same authorized staff LAN and reserve its private IP in the router. Confirm the staff network can reach the gateway and guest networks cannot. Do not expose this service to the public internet.
2. Use local DNS and a TLS certificate trusted by the test phones that matches the gateway's host. Never bypass TLS verification. Configure the firewall on the cafe PC for inbound TCP 8443 only from the authorized staff subnet. Route employees through this network, excluding guests, VPN and remote relays. The server cannot distinguish permitted Wi-Fi from unauthorized clients on the same reachable LAN.
3. Install Node 24, copy the source and lockfile without .local, .tools, secrets or test records, then run `npm ci`. Copy .env.example to a protected .env.gateway file. Fill LAN_IP, LAN_CIDR, TLS_CERT and TLS_KEY file paths, STAFF_WIFI, and GATEWAY_ID from the owner Settings screen. The Wi-Fi password is never needed.
4. For cloud staging, provision a separate high-entropy gateway secret on the PC and the Edge Function. Set GATEWAY_ID there as well. Set EDGE_URL to the HTTPS workforce function address. Run `node --env-file=.env.gateway gateway/server.ts`. Confirm the gateway in Settings. For an isolated test database on that PC only, build without VITE variables, set LOCAL_GATEWAY=on and instead run `node --env-file=.env.gateway scripts/dev.ts`. Do not use the unauthenticated development dashboard in a live environment.
5. Validate with a physical Android test phone and temporary synthetic account. Check connection, internet loss, a duplicate network name away from the gateway, Wi-Fi disconnection during capture and an expired session. Verify the server timestamp and both photos. Confirm fallback review procedures during PC or network failure. Configure a dedicated restricted service account and automatic restart only after successful testing.

## Backup and retention

- For development, shut down the server, then copy .local/postgres and .local/evidence together to restricted encrypted storage. Keep application version and migration IDs with the backup. Test restoration into an isolated copy using the same application version. Never restore over the working database.
- For staging or production, use a monitored PostgreSQL backup plus separate private bucket exports, account and role configuration, and protected recovery materials. Compare row counts, file hashes, permissions, payment totals and sample signed-photo reads in a separate restore project. Keep the originals until the restore is verified.
- No automatic photo purge is active. Confirm the retention window before implementing deletion. Review unreferenced uploads when the database response is uncertain. Preserve the event, audit and payroll history when approved evidence expires.
- Before release, test manager scope, failed logins, MFA recovery, RLS, service-role isolation, file limits, tamper resistance, credential rotation, real gateway loss and staff accessibility alternatives. Do not use face detection as identity proof or as a sole reason for salary deduction.

