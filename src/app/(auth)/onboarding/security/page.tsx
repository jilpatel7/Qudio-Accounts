import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SecurityShell } from "@/components/auth/security-shell";
import { MfaEnrollment } from "@/components/auth/mfa-enrollment";
import { SecuritySettings } from "@/components/auth/security-settings";
import { pageAccount } from "@/server/page-access";
import { accountSecurity } from "@/server/access";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Secure your account | Qudio Accounts",
};
export default async function SecurityOnboardingPage() {
  const account = await pageAccount();
  const state = await accountSecurity(account);
  if (state.enabled && !state.sessionVerified)
    redirect("/login?security=required");
  return (
    <SecurityShell
      email={account.user.email}
      title={
        state.enabled
          ? "Your account, protected."
          : "Set up two-factor authentication."
      }
      description={
        state.enabled
          ? "Manage your authenticator and recovery codes."
          : "Connect your authenticator app and verify a code to protect your account."
      }
    >
      {state.enabled ? <SecuritySettings /> : <MfaEnrollment />}
    </SecurityShell>
  );
}
