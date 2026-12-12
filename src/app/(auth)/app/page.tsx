import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SetupShell } from "@/components/onboarding/setup-shell";
import { pageAccount } from "@/server/page-access";
import { listMyFirms } from "@/server/firms";
import { headers } from "next/headers";
import {
  portalBusinesses,
  hasClientGrantHistory,
} from "@/server/portal/access";
import { portalBase } from "@/lib/portal";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your workspace | Qudio Accounts" };
export default async function AccountPage() {
  const account = await pageAccount();
  const pending = (await cookies()).get("qudio.pending-invitation")?.value;
  if (pending && /^[A-Za-z0-9_-]{43}$/.test(pending))
    redirect(`/invitations/${pending}`);
  const firms = await listMyFirms(account.user.id);
  const businesses = await portalBusinesses(await headers());
  if (
    !firms.length &&
    !businesses.length &&
    (await hasClientGrantHistory(account.user.id))
  )
    redirect("/portal");
  if (!firms.length && businesses.length) redirect("/portal");
  if (!businesses.length) await pageAccount({ mfa: true });
  if (!firms.length) redirect("/onboarding/firm");
  if (firms.length === 1 && !businesses.length)
    redirect(`/firm/${firms[0].id}`);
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
        {businesses.map((business) => (
          <li key={`${business.firmId}:${business.clientId}`}>
            <Link href={portalBase(business.firmId, business.clientId)}>
              <strong>{business.name}</strong>
              <span>{business.firmName} · Client portal</span>
            </Link>
          </li>
        ))}
      </ul>
    </SetupShell>
  );
}
