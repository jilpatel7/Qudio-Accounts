import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { EmailForm } from "@/components/auth/email-form";
export const metadata: Metadata = { title: "Reset password | Qudio Accounts" };
export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="A fresh start."
      description="Enter your account email and we’ll help you reset your password."
    >
      <EmailForm mode="recovery" />
    </AuthCard>
  );
}
