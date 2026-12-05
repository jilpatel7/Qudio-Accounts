"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { PasswordField } from "./password-field";
import { RecoveryCodes } from "./recovery-codes";

export function SecuritySettings() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [action, setAction] = useState<"codes" | "replace" | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !action) return;
    const password = String(
      new FormData(event.currentTarget).get("password") ?? "",
    );
    setBusy(true);
    setError("");
    try {
      if (action === "codes") {
        const result = await authClient.twoFactor.generateBackupCodes({
          password,
        });
        if (result.error)
          setError(
            result.error.message ||
              "Could not complete this security change. Please sign in again and retry.",
          );
        else {
          setCodes(result.data.backupCodes);
          setAction(null);
        }
      } else {
        const result = await authClient.twoFactor.disable({ password });
        if (result.error) {
          setError(
            result.error.message ||
              "Could not complete this security change. Please sign in again and retry.",
          );
          return;
        }
        router.refresh();
      }
    } catch {
      setError("We couldn’t connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="auth-notice">
        Your authenticator is enabled and this session has passed MFA.
      </p>
      <p className="auth-fine-print">
        Security changes require a sign-in within the last 10 minutes.{" "}
        <Link href="/login?security=required">Sign in again</Link> if needed.
      </p>
      {codes && <RecoveryCodes codes={codes} />}
      <Link className="button button-dark auth-submit" href="/app">
        Continue to workspace
      </Link>
      <div className="security-actions">
        <button
          className="auth-text-button"
          type="button"
          onClick={() => {
            setAction("codes");
            setError("");
          }}
        >
          Generate new recovery codes
        </button>
        <button
          className="auth-text-button"
          type="button"
          onClick={() => {
            setAction("replace");
            setError("");
          }}
        >
          Replace my authenticator
        </button>
      </div>
      {action && (
        <form
          className="auth-form security-confirm"
          method="post"
          onSubmit={submit}
          aria-busy={busy}
        >
          <p>
            {action === "codes"
              ? "Your previous recovery codes will stop working."
              : "Other sessions will be signed out. Finish setting up the replacement authenticator in this browser to regain firm access."}
          </p>
          <PasswordField label="Confirm your password" />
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
            {busy
              ? "Please wait…"
              : action === "codes"
                ? "Generate recovery codes"
                : "Replace authenticator"}
          </button>
        </form>
      )}
    </>
  );
}
