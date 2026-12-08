import Link from "next/link";
import { Pencil } from "lucide-react";
import { clientPageContext } from "@/server/clients/pages";
import { initials } from "@/components/workspace/modules";
import { ClientTabs } from "@/components/clients/client-tabs";
import { ArchiveClientButton } from "@/components/clients/archive-button";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
}) {
  const { firmId, clientId } = await params;
  const data = await clientPageContext(firmId, clientId);
  return { title: `${data.client.name} | Qudio Accounts` };
}
export default async function ClientLayout({
  params,
  children,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
  children: React.ReactNode;
}) {
  const { firmId, clientId } = await params,
    data = await clientPageContext(firmId, clientId),
    record = data.client;
  const base = `/firm/${firmId}/clients/${clientId}`;
  return (
    <>
      <Link className="cl-back" href={`/firm/${firmId}/clients`}>
        All clients
      </Link>
      <div className="cl-client-heading">
        <span className="cl-client-avatar">{initials(record.name)}</span>
        <div className="cl-heading-name">
          <span className="ws-eyebrow">CLIENT PROFILE</span>
          <h1>{record.name}</h1>
          <div className="cl-heading-tags">
            <span>
              {record.kind === "business" ? "Business" : "Individual"}
            </span>
            <span
              className={`ws-role-badge ${record.archivedAt ? "" : "is-owner"}`}
            >
              {record.archivedAt ? "Archived" : "Active"}
            </span>
            {!data.canManage && <span>Assigned to you</span>}
          </div>
        </div>
        {data.canManage && (
          <div className="cl-heading-actions">
            {!record.archivedAt && (
              <Link
                className="ws-button ws-button-primary"
                href={`${base}/edit`}
              >
                <Pencil size={15} />
                Edit client
              </Link>
            )}
            <ArchiveClientButton
              key={`${clientId}:${record.version}`}
              firmId={firmId}
              clientId={clientId}
              name={record.name}
              archived={!!record.archivedAt}
              version={record.version}
            />
          </div>
        )}
      </div>
      {record.archivedAt && (
        <p className="cl-archived-banner">
          This client is archived. Its records are kept for reference; restore
          it before making changes.
        </p>
      )}
      <ClientTabs base={base} canManage={data.canManage} />
      <div className="cl-client-content">{children}</div>
    </>
  );
}
