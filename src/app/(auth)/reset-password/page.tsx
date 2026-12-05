import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
export const metadata: Metadata = {
  title: "Choose a password | Qudio Accounts",
};
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const query = await searchParams;
  return (
    <AuthCard
      title="Choose a new password."
      description="Use a long, unique password for your Qudio account."
    >
      <ResetPasswordForm
        token={
          !query.error && typeof query.token === "string" ? query.token : null
        }
      />
    </AuthCard>
  );
}
