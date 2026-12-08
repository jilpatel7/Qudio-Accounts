import {
  InvitationList,
  ClientAccess,
} from "@/components/management/invitation-list";

import { clientPageContext } from "@/server/clients/pages";
import { ContactManager } from "@/components/clients/contact-manager";
import { ClientAssignments } from "@/components/clients/client-assignments";
export default async function ClientContactsPage({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
  searchParams: Promise<{ invitationPage?: string; grantPage?: string }>;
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
      {data.canManage && (
        <>
          <InvitationList
            firmId={firmId}
            clientId={clientId}
            base={`/firm/${firmId}/clients/${clientId}/contacts`}
            contacts={data.contacts}
            editable={canEdit}
            page={(await searchParams).invitationPage}
          />
          <ClientAccess
            firmId={firmId}
            clientId={clientId}
            base={`/firm/${firmId}/clients/${clientId}/contacts`}
            page={(await searchParams).grantPage}
          />
        </>
      )}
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
