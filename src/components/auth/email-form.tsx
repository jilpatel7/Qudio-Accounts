"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function EmailForm({ mode }: { mode: "verification" | "recovery" }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "")
      .trim()
      .toLowerCase();
    setBusy(true);
    setError("");
    try {
      const result =
        mode === "verification"
          ? await authClient.sendVerificationEmail({
              email,
              callbackURL: "/login?verified=1",
            })
          : await authClient.requestPasswordReset({
              email,
              redirectTo: "/reset-password",
            });
      if (result.error)
        setError(
          result.error.status === 429
            ? "Please wait a minute before trying again."
            : "We couldn’t process the request. Please try again shortly.",
        );
      else setSent(true);
    } catch {
      setError("We couldn’t connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {sent ? (
        <p className="auth-notice" role="status">
          If this address has an eligible account, an email has been requested.
          Check your inbox and spam folder.
        </p>
      ) : (
        <form
          className="auth-form"
          method="post"
          onSubmit={submit}
          aria-busy={busy}
        >
          <div className="auth-field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              required
              maxLength={254}
            />
          </div>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="button button-dark auth-submit"
            disabled={busy}
          >
            {busy
              ? "Please wait…"
              : mode === "verification"
                ? "Send verification email"
                : "Send reset email"}
          </button>
        </form>
      )}
      <p className="auth-alternate">
        <Link href="/login">Back to sign in</Link>
      </p>
    </>
  );
}
