import { Key, Lock, ShieldCheck } from "@gravity-ui/icons";
import { useEffect, useState } from "react";
import { BRAND } from "../../config/brand.ts";
import { markMfaVerified } from "../../lib/auth/session.ts";
import {
  getSupabaseClient,
  hasValidOwnerMfaSession,
  signOutCloud,
} from "../../lib/supabase/client.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorBanner } from "../ui/Feedback.tsx";
import { Input, Label } from "../ui/FormControls.tsx";
import { Badge, Card } from "../ui/Surface.tsx";

export function OwnerLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [activeSession, setActiveSession] = useState(false);
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setConfigured(false);
      return;
    }
    hasValidOwnerMfaSession().then((ok) => setActiveSession(ok));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) {
      setError(
        "Supabase public environment variables are not configured for this environment yet.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (factorId) {
        const { error: verifyErr } = await client.auth.mfa.challengeAndVerify({
          factorId,
          code: code.trim(),
        });
        if (verifyErr) throw verifyErr;
        markMfaVerified();
        window.location.href = "/owner";
        return;
      }

      const { error: signInErr } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) throw signInErr;

      const list = await client.auth.mfa.listFactors();
      if (list.error) throw list.error;
      if (list.data.totp.length) {
        setFactorId(list.data.totp[0].id);
        return;
      }

      const enroll = await client.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Dripzy ${Date.now()}`,
      });
      if (enroll.error) throw enroll.error;
      setQrCode(enroll.data.totp.qr_code);
      setFactorId(enroll.data.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md space-y-6">
      <div className="text-center space-y-3">
        <img
          src={BRAND.assets.wordmark}
          alt={BRAND.name}
          className="mx-auto h-9 w-auto rounded bg-[#211e19] px-3 py-1.5"
        />
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-strong)]">
            Owner & Admin Sign In
          </h1>
          <p className="mt-1 text-sm text-muted">
            Remote access protected by TOTP MFA (AAL2) with a 24-hour session cooldown.
          </p>
        </div>
        <div className="flex justify-center">
          <Badge tone={configured ? "good" : "warn"}>
            <ShieldCheck className="h-3.5 w-3.5" />
            {configured
              ? "Supabase Auth connected"
              : "Awaiting PUBLIC_SUPABASE_* env"}
          </Badge>
        </div>
      </div>

      {activeSession && (
        <div className="status-good rounded-xl p-4 text-sm space-y-3">
          <p className="font-semibold">
            You already have a verified AAL2 session (within 24h cooldown).
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href="/owner"
              className="inline-flex items-center rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)]"
            >
              Open Dashboard
            </a>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await signOutCloud();
                setActiveSession(false);
              }}
            >
              Sign Out
            </Button>
          </div>
        </div>
      )}

      {error && <ErrorBanner message={error} />}

      {qrCode && (
        <div className="text-center space-y-2 rounded-xl surface-subtle p-4">
          <p className="text-xs font-semibold">
            Scan this QR code in your authenticator app
          </p>
          <img
            src={qrCode}
            alt="TOTP authenticator QR code"
            className="mx-auto h-44 w-44 rounded-lg bg-white p-2"
          />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {factorId ? (
          <div className="space-y-1.5">
            <Label htmlFor="mfa-code">Authenticator Code (6 digits)</Label>
            <Input
              id="mfa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
            />
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="owner-email">Email</Label>
              <Input
                id="owner-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="owner-password">Password</Label>
              <Input
                id="owner-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
              />
            </div>
          </>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={busy || !configured}
        >
          {factorId ? (
            <>
              <Key className="h-4 w-4" />
              {busy ? "Verifying…" : "Verify MFA Code"}
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" />
              {busy ? "Signing in…" : "Continue to MFA"}
            </>
          )}
        </Button>
      </form>
    </Card>
  );
}
