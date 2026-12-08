import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SetupShell } from "@/components/onboarding/setup-shell";
import { pageAccount } from "@/server/page-access";
import { listMyFirms } from "@/server/firms";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your workspace | Qudio Accounts" };
export default async function AccountPage() {
  const account = await pageAccount();
  const pending = (await cookies()).get("qudio.pending-invitation")?.value;
  if (pending && /^[A-Za-z0-9_-]{43}$/.test(pending))
    redirect(`/invitations/${pending}`);
  await pageAccount({ mfa: true });
  const firms = await listMyFirms(account.user.id);
  if (!firms.length) redirect("/onboarding/firm");
  if (firms.length === 1) redirect(`/firm/${firms[0].id}`);
  return (
    <SetupShell
      email={account.user.email}
      step="workspace"
      title="Choose your workspace."
      description="Open one of the firms you have access to."
    >
      <ul className="workspace-choices">
        {firms.map((firm) => (
          <li key={firm.id}>
            <Link href={`/firm/${firm.id}`}>
              <strong>{firm.name}</strong>
              <span>{firm.role}</span>
            </Link>
          </li>
        ))}
      </ul>
    </SetupShell>
  );
}
