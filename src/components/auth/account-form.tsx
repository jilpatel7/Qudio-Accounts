"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { PasswordField } from "./password-field";

export function AccountForm({
  mode,
  verified = false,
  portal = false,
}: {
  mode: "register" | "login";
  verified?: boolean;
  portal?: boolean;
}) {
  const router = useRouter();
  const loginPath = portal ? "/portal/login" : "/login";
  const verificationDestination = `${loginPath}?verified=1`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [resent, setResent] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "")
      .trim()
      .toLowerCase();
    const password = String(data.get("password") ?? "");
    setBusy(true);
    setError("");
    setNeedsVerification(false);
    try {
      if (mode === "register") {
        if (password !== String(data.get("confirm-password") ?? "")) {
          setError(
            "Passwords do not match. Please enter the same password in both fields.",
          );
          return;
        }
        const name = String(data.get("name") ?? "").trim();
        if (!name || name.length > 100) {
          setError("Enter your name, up to 100 characters.");
          return;
        }
        const result = await authClient.signUp.email({
          name,
          email,
          password,
          callbackURL: verificationDestination,
        });
        if (result.error) {
          setError(
            result.error.status === 429
              ? "Too many attempts. Please wait a minute and try again."
              : "We couldn’t create your account. Please check your details and try again.",
          );
          return;
        }
        setRegisteredEmail(email);
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          if (result.error.code === "EMAIL_NOT_VERIFIED") {
            setNeedsVerification(true);
            setError("Verify your email before signing in.");
          } else
            setError(
              result.error.status === 429
                ? "Too many attempts. Please wait a minute and try again."
                : "The email or password is incorrect. Please try again.",
            );
          return;
        }
        router.replace(
          result.data &&
            "twoFactorRedirect" in result.data &&
            result.data.twoFactorRedirect
            ? "/two-factor"
            : portal
              ? "/app"
              : "/onboarding/security",
        );
        router.refresh();
      }
    } catch {
      setError("We couldn’t connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await authClient.sendVerificationEmail({
        email: registeredEmail,
        callbackURL: verificationDestination,
      });
      if (result.error)
        setError("Please wait a minute before requesting another email.");
      else setResent(true);
    } catch {
      setError("We couldn’t connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  if (registeredEmail)
    return (
      <div className="auth-confirmation auth-registration-confirmation">
        <span className="auth-confirmation-icon">
          <MailCheck size={28} />
        </span>
        <h2>Check your inbox</h2>
        <p>
          We’ve requested a verification email for{" "}
          <strong>{registeredEmail}</strong>. If this address already has an
          account, you can sign in or reset its password.
        </p>
        <p>Open the verification link, then return here to sign in.</p>
        {resent && (
          <p className="auth-notice" role="status">
            A new verification email has been requested.
          </p>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <Link href={loginPath} className="button button-dark auth-submit">
          Continue to sign in
        </Link>
        <button
          type="button"
          className="auth-text-button"
          disabled={busy || resent}
          onClick={resend}
        >
          {busy
            ? "Requesting email…"
            : resent
              ? "Email requested"
              : "Resend verification email"}
        </button>
      </div>
    );

  return (
    <>
      {verified && (
        <p className="auth-notice" role="status">
          Your verification link was processed. Sign in to continue.
        </p>
      )}
      <form
        className={`auth-form${mode === "register" ? " auth-register-form" : ""}`}
        method="post"
        onSubmit={submit}
        aria-busy={busy}
      >
        {mode === "register" && (
          <div className="auth-field">
            <label htmlFor="name">Your name</label>
            <input
              id="name"
              name="name"
              autoComplete="name"
              required
              maxLength={100}
            />
          </div>
        )}
        <div className="auth-field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={254}
          />
        </div>
        <PasswordField newPassword={mode === "register"} />
        {mode === "register" && (
          <PasswordField
            id="confirm-password"
            label="Confirm password"
            newPassword
          />
        )}
        {mode === "login" && (
          <Link className="auth-forgot" href="/forgot-password">
            Forgot password?
          </Link>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        {needsVerification && (
          <Link href="/verify-email" className="auth-inline-link">
            Request a verification email
          </Link>
        )}
        <button
          className="button button-dark auth-submit"
          type="submit"
          disabled={busy}
        >
          {busy
            ? "Please wait…"
            : mode === "register"
              ? "Create account"
              : "Sign in"}
        </button>
      </form>
      {!portal && (
        <p className="auth-alternate">
          {mode === "register"
            ? "Already have an account? "
            : "New to Qudio Accounts? "}
          <Link href={mode === "register" ? "/login" : "/register"}>
            {mode === "register" ? "Sign in" : "Create an account"}
          </Link>
        </p>
      )}
      {portal && (
        <p className="auth-alternate">
          {mode === "register" ? (
            <Link href={loginPath}>Already have an account? Sign in</Link>
          ) : (
            "New here? Open the invitation email from your CA firm to create your password."
          )}
        </p>
      )}
      {mode === "register" && (
        <p className="auth-small-print">
          Client or employee? If you received an invitation, use its link to
          join the correct workspace.
        </p>
      )}
    </>
  );
}
