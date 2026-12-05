import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SetupShell } from "@/components/onboarding/setup-shell";
import { FirmForm } from "@/components/auth/firm-form";
import { pageAccount } from "@/server/page-access";
import { listMyFirms } from "@/server/firms";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Set up your firm | Qudio Accounts",
};
export default async function FirmOnboardingPage() {
  const account = await pageAccount({ mfa: true });
  if ((await listMyFirms(account.user.id)).length) redirect("/app");
  return (
    <SetupShell
      email={account.user.email}
      step="firm"
      title="Let's set up your firm."
      description="Set up your firm workspace. Start on your own or prepare for a growing team."
    >
      <FirmForm />
    </SetupShell>
  );
}
