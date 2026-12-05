"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function MfaChallenge() {
  const router = useRouter();
  const [backup, setBackup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const code = String(
      new FormData(event.currentTarget).get("code") ?? "",
    ).trim();
    setBusy(true);
    setError("");
    try {
      const result = backup
        ? await authClient.twoFactor.verifyBackupCode({ code })
        : await authClient.twoFactor.verifyTotp({ code });
      if (result.error) {
        setError(
          "The code wasn’t accepted or your sign-in request expired. Try again, or return to sign in.",
        );
        return;
      }
      router.replace("/app");
      router.refresh();
    } catch {
      setError("We couldn’t connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <form
        key={backup ? "backup" : "totp"}
        className="auth-form"
        method="post"
        onSubmit={submit}
        aria-busy={busy}
      >
        <div className="auth-field">
          <label htmlFor="verification-code">
            {backup ? "Recovery code" : "Authenticator code"}
          </label>
          <input
            id="verification-code"
            name="code"
            inputMode={backup ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            pattern={backup ? undefined : "[0-9]{6}"}
            minLength={backup ? 1 : 6}
            maxLength={backup ? 128 : 6}
            required
            autoFocus
          />
          <small>
            {backup
              ? "Each recovery code can be used only once."
              : "Enter the current six-digit code from your authenticator app."}
          </small>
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
          {busy ? "Verifying…" : "Verify and sign in"}
        </button>
      </form>
      <button
        className="auth-text-button"
        type="button"
        disabled={busy}
        onClick={() => {
          setBackup(!backup);
          setError("");
        }}
      >
        {backup ? "Use my authenticator instead" : "Use a recovery code"}
      </button>
      <p className="auth-alternate">
        <Link href="/login">Return to sign in</Link>
      </p>
    </>
  );
}
