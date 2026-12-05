import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/server/auth";
import { SecurityShell } from "@/components/auth/security-shell";
import { MfaChallenge } from "@/components/auth/mfa-challenge";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Verify your sign-in | Qudio Accounts",
};
export default async function TwoFactorPage() {
  if (await getAuth().api.getSession({ headers: await headers() }))
    redirect("/app");
  return (
    <SecurityShell
      title="Verify your sign-in."
      description="Enter the six-digit code from your authenticator app to finish signing in."
    >
      <MfaChallenge />
    </SecurityShell>
  );
}
