import { headers } from "next/headers";
import { listInvitations, listGrants } from "@/server/management/invitations";
import { operationPage } from "@/server/operations/pages";
import { Badge } from "@/components/ui/controls";
import {
  Table,
  Pagination,
  EmptyRecords,
} from "@/components/operations/list-shell";
import { InviteForm, ManagementAction } from "./actions";
export async function InvitationList({
  firmId,
  clientId,
  page,
  base,
  contacts,
  editable = true,
}: {
  firmId: string;
  clientId?: string;
  page?: string;
  base: string;
  contacts?: { name: string; email: string }[];
  editable?: boolean;
}) {
  const data = await operationPage(
    listInvitations(
      await headers(),
      firmId,
      clientId ? "client" : "staff",
      clientId,
      page,
    ),
  );
  return (
    <section className="ws-panel">
      <div className="op-card op-card-heading">
        <div>
          <h2>{clientId ? "Client invitations" : "Team invitations"}</h2>
          <p className="op-muted">
            Delivery and access are tracked separately.
          </p>
        </div>
        {editable && (!clientId || !!contacts?.length) && (
          <InviteForm firmId={firmId} clientId={clientId} contacts={contacts} />
        )}
      </div>
      {data.records.length ? (
        <Table
          caption="Invitations"
          headings={["Email / role", "Access", "Email delivery", "Actions"]}
        >
          {data.records.map((row) => (
            <tr key={row.id}>
              <td>
                <strong>{row.email}</strong>
                <span className="op-cell-secondary">
                  {row.role === "member" ? "Employee" : row.role}
                </span>
              </td>
              <td>
                <Badge value={row.state} />
                <span className="op-cell-secondary">
                  Expires {row.expiresAt.toLocaleDateString("en-IN")}
                </span>
              </td>
              <td>
                <Badge value={row.delivery} />
              </td>
              <td>
                <div className="op-action-row">
                  {editable && ["pending", "expired"].includes(row.state) && (
                    <ManagementAction
                      label="Resend"
                      endpoint={`/api/firm/${firmId}/invitations/${row.id}`}
                      method="PATCH"
                      payload={{ action: "resend", version: row.version }}
                    />
                  )}
                  {row.state === "pending" && (
                    <ManagementAction
                      label="Revoke"
                      endpoint={`/api/firm/${firmId}/invitations/${row.id}`}
                      method="PATCH"
                      payload={{ action: "revoke", version: row.version }}
                    />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyRecords
          title="No invitations yet."
          description={
            clientId && !contacts?.length
              ? "Add a contact before inviting someone to this client."
              : "Invite someone when you are ready to give them access."
          }
        />
      )}
      <Pagination
        base={base}
        search={{}}
        data={data}
        pageParam="invitationPage"
      />
    </section>
  );
}
export async function ClientAccess({
  firmId,
  clientId,
  base,
  page,
}: {
  firmId: string;
  clientId: string;
  base: string;
  page?: string;
}) {
  const data = await operationPage(
    listGrants(await headers(), firmId, clientId, page),
  );
  return (
    <section className="ws-panel">
      <div className="op-card">
        <h2>Accepted client access</h2>
        <p className="op-muted">
          These people can represent this business when using the client portal.
        </p>
      </div>
      {data.records.length ? (
        <Table caption="Client access" headings={["Email", "Status", "Action"]}>
          {data.records.map((r) => (
            <tr key={r.id}>
              <td>{r.email}</td>
              <td>
                <Badge value={r.revokedAt ? "revoked" : "active"} />
              </td>
              <td>
                {!r.revokedAt && (
                  <ManagementAction
                    label="Revoke access"
                    endpoint={`/api/firm/${firmId}/client-grants/${r.id}`}
                    payload={{ version: r.version }}
                  />
                )}
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyRecords
          title="No accepted invitations."
          description="Saving contacts and sending invitations do not grant access until acceptance."
        />
      )}
      <Pagination base={base} search={{}} data={data} pageParam="grantPage" />
    </section>
  );
}
