import { firmPageContext } from "@/server/page-access";
import type { portalPublication } from "@/server/db/portal-schema";
import { publicationFor } from "@/server/portal/publications";
import type { PortalKind } from "@/lib/portal";
import { ShareForm } from "./share-form";

export async function PublicationPanel({
  firmId,
  clientId,
  kind,
  resourceId,
  defaultTitle,
  publication,
  clientSubmission = false,
}: {
  firmId: string;
  clientId: string;
  kind: PortalKind;
  resourceId: string;
  defaultTitle: string;
  publication?: typeof portalPublication.$inferSelect | null;
  clientSubmission?: boolean;
}) {
  const context = await firmPageContext(firmId);
  if (!["owner", "admin"].includes(context.workspace.role)) return null;
  const record =
    publication === undefined
      ? await publicationFor(firmId, kind, resourceId)
      : publication;
  return (
    <section className="ws-panel op-card ca-no-print">
      <h2>Client portal sharing</h2>
      <p>
        {clientSubmission
          ? "This client submission is visible while its request is shared. Use this form to publish feedback; withdraw the request to hide its submissions."
          : record && !record.withdrawnAt
            ? "Published to all active contacts of this business."
            : "Private to your firm. This record is not published to the client portal."}
      </p>
      <p className="op-hint">
        Review the title, description and date below. Only this client-facing
        content is published. Internal notes and review reasons stay private.
        Sharing a file releases this exact version.
      </p>
      <ShareForm
        firmId={firmId}
        clientId={clientId}
        kind={kind}
        resourceId={resourceId}
        defaultTitle={defaultTitle}
        clientSubmission={clientSubmission}
        record={
          record
            ? {
                title: record.title,
                summary: record.summary,
                publicDate: record.publicDate,
                publicStatus: record.publicStatus,
                version: record.version,
                shared: !record.withdrawnAt,
              }
            : null
        }
      />
    </section>
  );
}
