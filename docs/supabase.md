# Dripzy Supabase setup on the development PC

Use a **new, empty Free project** for testing. The existing local database stays separate. You can stop after any numbered section and tell me which one you finished. Use sample employee data.

## 1. Create a test project

1. Sign in to [Supabase](https://supabase.com/dashboard). Use an account you control.
2. Create or select a Free organization, then select **New project**. Use **dripzy-attendance-test** as the name.
3. Generate a unique database password. Save it privately in your password manager. The Dripzy preview does not ask for it. Choose **South Asia (Mumbai)** under specific regions, code **ap-south-1**, if available. Check this before creating the project because the [region cannot be edited in place](https://supabase.com/docs/guides/platform/regions).
4. Keep the Data API enabled. Leave the workforce schema private. Create the project and wait until the dashboard is ready. Do not select paid options.

## 2. Create one owner

1. In the project, go to **Authentication → Sign In / Providers**. Keep the email provider enabled. Turn off **Allow new users to sign up** and leave anonymous sign-ins off. Save. See [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration).
2. In **Authentication → Users**, choose **Add user → Create new user**. Enter your own email and a new password for the Dripzy owner login. Keep it different from the database password. Auto-confirm only your own verified email or complete the email confirmation.
3. Verify that the only entry in Users is your confirmed owner account. The Supabase dashboard account and Dripzy owner login are separate. Do not add staff or managers yet.

## 3. Install the database and storage

1. In this folder open [Dripzy-Supabase-Setup.sql](../deliverables/Dripzy-Supabase-Setup.sql) in a text editor and copy the entire file. If using a fresh source checkout, generate it with `node scripts/supabase-setup.ts`.
2. In the test project go to **SQL Editor → New query**. Paste the whole script, review the project name and run it once. It creates the workforce schema, database functions and two private storage buckets, then grants the sole confirmed user the owner role. It does not import any employees.
3. Look for **Dripzy ready** with **1** owner and **2** private buckets. Verify **Storage** lists private attendance and documents buckets. If you get an error, stop and share just the error text with identifiers removed. Do not rerun individual fragments, mix this with CLI migrations or delete a project to retry.

## 4. Connect the owner preview

1. In **Edge Functions → Secrets** add a secret named **ADMIN_ORIGIN** with the exact value `http://127.0.0.1:5181` and save. No trailing slash. Leave the built-in Supabase credentials alone. See [function environment variables](https://supabase.com/docs/guides/functions/secrets).
2. Go to **Edge Functions → Deploy a new function → Via Editor**. Set the function name to **workforce**. Replace the complete contents of index.ts with [the supplied TypeScript](../supabase/functions/workforce/index.ts). Deploy it. See [the dashboard guide](https://supabase.com/docs/guides/functions/quickstart-dashboard). For this owner-only browser test leave the default JWT check enabled. The later signed cafe gateway integration requires its own deployment checks. Do not open the gateway now.
3. In the project **Connect** dialog, copy the **Project URL** (https://…supabase.co) and **Publishable key** (starts with sb_publishable_). If needed, find the publishable key under **Settings → API Keys**. [Supabase explains the key types](https://supabase.com/docs/guides/getting-started/api-keys).
4. Double-click [Start Supabase Preview.cmd](../Start%20Supabase%20Preview.cmd) on this PC. Paste the project URL, press Enter, then paste the publishable key and press Enter. The launcher accepts only public configuration, saves it under .local/staging-public.json and builds a separate preview. For a different project, use `node scripts/staging.mjs --change` in the project folder.
5. Keep the window open and go to [the Supabase preview](http://127.0.0.1:5181). Use the Dripzy owner login created in section 2. On first login scan the QR code with an authenticator app, then enter the current code in the Dripzy window. Never send a password, QR code, token, secret key, service role key or one-time code in chat.
6. Complete setup, leaving optional staffing fields blank. Try changing **Settings → Edit staffing** and **Settings → Edit rules**, then sign in again to verify persistence. This test uses the cloud project. The [local dashboard](http://127.0.0.1:5180) on port 5180 is independent and does not synchronize with it.

## 5. Stop before using real records

The browser test does not activate your cafe gateway, publish a site, package remote Android builds or enable real payroll. Review the remaining [deployment checks](deployment.md) before a pilot. The database installer has been exercised against simulated Supabase tables locally. A successful test on your actual project is still required.
