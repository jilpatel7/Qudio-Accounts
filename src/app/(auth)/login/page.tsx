import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { AccountForm } from "@/components/auth/account-form";
export const metadata: Metadata = { title: "Sign in | Qudio Accounts" };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    verified?: string;
    error?: string;
    security?: string;
  }>;
}) {
  const query = await searchParams;
  return (
    <AuthCard
      title="A clearer day starts here."
      description="Sign in to your Qudio Accounts account."
    >
      {query.security === "required" && (
        <p className="auth-notice" role="status">
          Sign in again to verify your authenticator for this session.
        </p>
      )}
      {query.error && (
        <p className="auth-error" role="alert">
          The verification link is invalid or has expired. Request a new
          verification email.
        </p>
      )}
      <AccountForm mode="login" verified={query.verified === "1"} />
    </AuthCard>
  );
}
