"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { PasswordField } from "./password-field";

export function ResetPasswordForm({ token }: { token: string | null }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;
    const newPassword = String(
      new FormData(event.currentTarget).get("password") ?? "",
    );
    setBusy(true);
    setError("");
    try {
      const result = await authClient.resetPassword({ newPassword, token });
      if (result.error)
        setError(
          "This reset link may have expired or already been used. Request a new link and try again.",
        );
      else {
        setDone(true);
        window.history.replaceState(null, "", "/reset-password");
      }
    } catch {
      setError("We couldn’t connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  if (done)
    return (
      <div className="auth-confirmation">
        <p className="auth-notice" role="status">
          Your password has been changed and previous sessions have been signed
          out.
        </p>
        <Link href="/login" className="button button-dark auth-submit">
          Sign in with your new password
        </Link>
      </div>
    );
  if (!token)
    return (
      <>
        <p className="auth-error" role="alert">
          This reset link is missing or invalid. Request a new one to continue.
        </p>
        <Link
          href="/forgot-password"
          className="button button-dark auth-submit"
        >
          Request a reset link
        </Link>
      </>
    );
  return (
    <form
      className="auth-form"
      method="post"
      onSubmit={submit}
      aria-busy={busy}
    >
      <PasswordField label="New password" newPassword />
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button button-dark auth-submit"
        disabled={busy}
        type="submit"
      >
        {busy ? "Updating password…" : "Set new password"}
      </button>
    </form>
  );
}
