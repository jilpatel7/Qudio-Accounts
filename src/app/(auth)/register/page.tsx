import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { AccountForm } from "@/components/auth/account-form";
export const metadata: Metadata = { title: "Create account | Qudio Accounts" };
export default function RegisterPage() {
  return (
    <AuthCard
      title="Make room for your practice."
      description="Create your Qudio account. Start with your name and email."
    >
      <AccountForm mode="register" />
    </AuthCard>
  );
}
