import { redirect } from "next/navigation";
import { clientPageContext } from "@/server/clients/pages";
import { ClientForm } from "@/components/clients/client-form";
export default async function EditClientPage({
  params,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
}) {
  const { firmId, clientId } = await params,
    data = await clientPageContext(firmId, clientId);
  if (!data.canManage || data.client.archivedAt)
    redirect(`/firm/${firmId}/clients/${clientId}`);
  return (
    <section className="ws-panel cl-form-panel">
      <div className="ws-panel-heading">
        <div>
          <h2>Edit client profile</h2>
          <p>Changes are saved to this client only.</p>
        </div>
      </div>
      <ClientForm
        key={`${clientId}:${data.client.version}`}
        firmId={firmId}
        record={data.client}
      />
    </section>
  );
}
