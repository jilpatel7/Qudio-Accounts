import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { firmPageContext } from "@/server/page-access";
import { managesClients } from "@/server/clients/access";
import { ClientForm } from "@/components/clients/client-form";
export const metadata: Metadata = { title: "Add client | Qudio Accounts" };
export default async function NewClientPage({
  params,
}: {
  params: Promise<{ firmId: string }>;
}) {
  const { firmId } = await params,
    context = await firmPageContext(firmId);
  if (!managesClients(context.workspace.role))
    redirect(`/firm/${firmId}/clients`);
  return (
    <>
      <Link href={`/firm/${firmId}/clients`} className="cl-back">
        All clients
      </Link>
      <div className="ws-page-heading">
        <div>
          <span className="ws-eyebrow">GROW YOUR PRACTICE</span>
          <h1>Add a client</h1>
          <p>
            Start with the essentials. Add contacts after creating the profile.
          </p>
        </div>
      </div>
      <section className="ws-panel cl-form-panel">
        <ClientForm key={firmId} firmId={firmId} />
      </section>
    </>
  );
}
