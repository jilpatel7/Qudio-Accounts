import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { EmailForm } from "@/components/auth/email-form";
export const metadata: Metadata = { title: "Verify email | Qudio Accounts" };
export default function VerifyEmailPage() {
  return (
    <AuthCard
      title="Let’s verify your email."
      description="Request a fresh verification link to confirm your email address."
    >
      <EmailForm mode="verification" />
    </AuthCard>
  );
}
