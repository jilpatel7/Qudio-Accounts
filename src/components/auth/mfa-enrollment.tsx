"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { AuthenticatorQr } from "./authenticator-qr";
import { RecoveryCodes } from "./recovery-codes";

type Enrollment = { totpURI: string; backupCodes: string[] };

export function MfaEnrollment({ allowSkip = false }: { allowSkip?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<Enrollment | null>(null);
  const [phase, setPhase] = useState<"scan" | "verify" | "recovery">("scan");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [signInRequired, setSignInRequired] = useState(false);
  const skipLink = allowSkip ? (
    <Link className="auth-text-button" href="/app">
      Skip for now
    </Link>
  ) : null;

  const begin = useCallback(
    async (signal?: AbortSignal) => {
      setBusy(true);
      setError("");
      setSignInRequired(false);
      try {
        const response = await fetch("/api/security/enrollment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
          signal,
        });
        const result = await response.json();
        if (signal?.aborted) return;
        if (!response.ok) {
          if (result.code === "MFA_ALREADY_ENABLED") {
            router.replace("/app");
            return;
          }
          setSignInRequired(
            response.status === 401 ||
              result.code === "RECENT_PASSWORD_REQUIRED",
          );
          setError(
            result.error ||
              "Could not prepare your authenticator. Please try again.",
          );
          return;
        }
        if (
          typeof result.totpURI !== "string" ||
          !Array.isArray(result.backupCodes) ||
          !result.backupCodes.every((code: unknown) => typeof code === "string")
        )
          throw new Error("Invalid enrollment response");
        setPending(result);
      } catch {
        if (!signal?.aborted)
          setError("Could not connect. Please try again shortly.");
      } finally {
        if (!signal?.aborted) setBusy(false);
      }
    },
    [router],
  );

  useEffect(() => {
    const controller = new AbortController();
    void begin(controller.signal);
    return () => controller.abort();
  }, [begin]);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const code = String(
      new FormData(event.currentTarget).get("code") ?? "",
    ).trim();
    setBusy(true);
    setError("");
    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
      if (result.error) {
        if (result.error.code === "RECENT_PASSWORD_REQUIRED") {
          setSignInRequired(true);
          setError(
            "Your password verification expired. Sign in again to finish setup.",
          );
          return;
        }
        setError(
          "That code was not accepted. Enter the current code from your authenticator app.",
        );
        return;
      }
      setPhase("recovery");
    } catch {
      setError("Could not connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  if (!pending)
    return (
      <div aria-busy={busy}>
        {busy ? (
          <p className="security-loading" role="status">
            Preparing your secure QR code...
          </p>
        ) : (
          <>
            <p className="auth-error" role="alert">
              {error}
            </p>
            {signInRequired ? (
              <Link
                className="button button-dark auth-submit"
                href="/login?security=required"
              >
                Sign in again
              </Link>
            ) : (
              <button
                className="button button-dark auth-submit"
                type="button"
                onClick={() => void begin()}
              >
                Try again
              </button>
            )}
          </>
        )}
        {skipLink}
      </div>
    );

  if (phase === "recovery")
    return (
      <div>
        <p className="auth-notice" role="status">
          Your authenticator is verified. Two-factor authentication is now
          enabled.
        </p>
        <RecoveryCodes codes={pending.backupCodes} />
        <form
          className="auth-form"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            router.replace("/app");
            router.refresh();
          }}
        >
          <label className="saved-codes">
            <input type="checkbox" required />I saved my recovery codes
            somewhere safe.
          </label>
          <button className="button button-dark auth-submit" type="submit">
            Continue
          </button>
        </form>
      </div>
    );

  if (phase === "scan")
    return (
      <div className="security-scan">
        <span className="security-step-caption">
          CONNECT YOUR AUTHENTICATOR
        </span>
        <AuthenticatorQr uri={pending.totpURI} />
        <button
          className="button button-dark auth-submit"
          type="button"
          onClick={() => {
            setError("");
            setPhase("verify");
          }}
        >
          I scanned the QR code
        </button>
        {skipLink}
      </div>
    );

  return (
    <div>
      <span className="security-step-caption">CONFIRM YOUR AUTHENTICATOR</span>
      <h2 className="security-stage-title">Enter your authenticator code</h2>
      <p className="security-stage-description">
        Open the account you just added to your authenticator app. Enter its
        current six-digit code below.
      </p>
      <form
        className="auth-form"
        method="post"
        onSubmit={verify}
        aria-busy={busy}
      >
        <div className="auth-field">
          <label htmlFor="setup-code">Authenticator code</label>
          <input
            className="security-code-input"
            id="setup-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            minLength={6}
            maxLength={6}
            required
            autoFocus
          />
        </div>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button button-dark auth-submit"
          type="submit"
          disabled={busy}
        >
          {busy ? "Verifying..." : "Verify authenticator"}
        </button>
      </form>
      {signInRequired && (
        <Link className="auth-text-button" href="/login?security=required">
          Sign in again
        </Link>
      )}
      <button
        className="auth-text-button"
        type="button"
        disabled={busy}
        onClick={() => {
          setPhase("scan");
          setError("");
        }}
      >
        Back to QR code
      </button>
      {skipLink}
    </div>
  );
}
