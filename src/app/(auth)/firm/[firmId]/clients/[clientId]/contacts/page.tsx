import { ShieldCheck } from "lucide-react";
import { clientPageContext } from "@/server/clients/pages";
import { ContactManager } from "@/components/clients/contact-manager";
import { ClientAssignments } from "@/components/clients/client-assignments";
export default async function ClientContactsPage({
  params,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
}) {
  const { firmId, clientId } = await params,
    data = await clientPageContext(firmId, clientId),
    canEdit = data.canManage && !data.client.archivedAt;
  return (
    <div className="cl-contact-sections">
      <ContactManager
        key={`${clientId}:${canEdit}:${data.contacts.map((contact) => `${contact.id}:${contact.version}`).join("|")}`}
        firmId={firmId}
        clientId={clientId}
        contacts={data.contacts}
        canEdit={canEdit}
      />
      <section className="cl-portal-note">
        <ShieldCheck size={24} />
        <div>
          <h2>Portal access is separate.</h2>
          <p>
            Saving a contact does not create a login or grant access. Client
            portal invitations are coming in the invitation module.
          </p>
        </div>
        <span className="ws-badge">Coming soon</span>
      </section>
      {canEdit ? (
        <ClientAssignments
          key={`${clientId}:${data.client.version}`}
          firmId={firmId}
          clientId={clientId}
          version={data.client.version}
          assigned={data.assigned}
        />
      ) : (
        data.canManage && (
          <section className="ws-panel cl-record-card">
            <h2>Assigned staff</h2>
            <p>
              {data.assigned.map((person) => person.name).join(", ") ||
                "No employees assigned."}
            </p>
          </section>
        )
      )}
    </div>
  );
}
