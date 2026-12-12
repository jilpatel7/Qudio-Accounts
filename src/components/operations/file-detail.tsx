import Link from "next/link";
import { headers } from "next/headers";
import { requireDocumentRequest } from "@/server/operations/access";
import { fileHistory, operationHistory } from "@/server/operations/details";
import { operationPage } from "@/server/operations/pages";
import type { OperationSearch } from "@/server/operations/reads";
import { Badge } from "@/components/ui/controls";
import { reviewStatuses } from "@/lib/operations";
import { ReviewForm, UploadForm } from "./actions";
import { DetailHeader, ArchivedNotice } from "./detail-shell";
import { History, Table, Pagination, fileSize } from "./list-shell";
import { PublicationPanel } from "@/components/portal/publication-panel";
export async function FileDetail({
  firmId,
  id,
  search,
}: {
  firmId: string;
  id: string;
  search: OperationSearch;
}) {
  const data = await operationPage(
      fileHistory(await headers(), firmId, id, search),
    ),
    context = data.context,
    file = context.document,
    work = context.record,
    base = `/firm/${firmId}`;
  const request = file.requestId
    ? await operationPage(
        requireDocumentRequest(await headers(), firmId, file.requestId),
      )
    : null;
  const editable =
    !context.clientArchivedAt &&
    work.status !== "cancelled" &&
    (file.kind === "support"
      ? request?.request.status === "open" && work.status !== "completed"
      : work.status !== "completed" || context.canReview);
  return (
    <>
      <DetailHeader
        back={
          file.requestId
            ? `${base}/documents/requests/${file.requestId}`
            : `${base}/work/${work.id}?tab=deliverables`
        }
        backLabel={file.requestId ? "Back to document request" : "Back to work"}
        eyebrow={
          file.kind === "support" ? "SUPPORTING DOCUMENT" : "WORK DELIVERABLE"
        }
        title={file.title}
        subtitle={
          <>
            <Link href={`${base}/clients/${file.clientId}`}>
              {context.clientName}
            </Link>
            <Link href={`${base}/work/${work.id}`}>{work.title}</Link>
            <Badge value="private">Private file</Badge>
          </>
        }
        actions={
          editable && (
            <UploadForm
              firmId={firmId}
              workId={work.id}
              documentId={id}
              requestId={file.requestId}
              kind={file.kind as "support" | "deliverable"}
            />
          )
        }
      />
      <ArchivedNotice archived={!!context.clientArchivedAt} />
      <section className="ws-panel">
        <div className="op-card">
          <h2>Version history</h2>
          <p className="op-muted">
            The latest version is v{file.latestVersion}. Earlier versions remain
            available for reference.
          </p>
        </div>
        <Table
          caption="File version history"
          headings={["Version / file", "Review", "Review note", "Actions"]}
        >
          {data.records.map((row) => (
            <tr key={row.id}>
              <td>
                <strong>
                  v{row.ordinal}
                  {row.ordinal === file.latestVersion ? " / latest" : ""}
                </strong>
                <span className="op-cell-secondary">
                  {row.originalName} &middot; {fileSize(row.size)}
                </span>
                <span className="op-cell-secondary">
                  {row.portalSource ? "Client portal upload" : "Staff upload"} ·{" "}
                  {row.uploadedBy}
                </span>
                <span className="op-cell-secondary">
                  {row.createdAt.toLocaleDateString("en-IN", {
                    timeZone: context.workspace.timeZone,
                  })}
                </span>
              </td>
              <td>
                <Badge value={row.reviewStatus}>
                  {
                    reviewStatuses[
                      row.reviewStatus as keyof typeof reviewStatuses
                    ]
                  }
                </Badge>
                {row.reviewer && (
                  <span className="op-cell-secondary">{row.reviewer}</span>
                )}
              </td>
              <td>
                <span className="op-prose">
                  {row.reviewReason || "No review note"}
                </span>
              </td>
              <td>
                <div className="op-action-row">
                  <a
                    className="op-text-link"
                    href={`/api/firm/${firmId}/documents/files/${id}/versions/${row.id}/download`}
                  >
                    Download
                  </a>
                  {editable &&
                    context.canReview &&
                    row.ordinal === file.latestVersion && (
                      <ReviewForm
                        key={`${row.id}:${row.version}`}
                        firmId={firmId}
                        documentId={id}
                        versionId={row.id}
                        version={row.version}
                      />
                    )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
        <Pagination
          base={`${base}/documents/files/${id}`}
          search={search}
          data={data}
        />
      </section>
      {context.canManage && !context.clientArchivedAt && (
        <details className="ws-panel op-card">
          <summary>Share exact file versions / client-facing feedback</summary>
          {data.records.map((row) => (
            <div key={row.id}>
              <h3>
                Version {row.ordinal} · {row.originalName}
              </h3>
              <PublicationPanel
                firmId={firmId}
                clientId={file.clientId}
                kind="version"
                resourceId={row.id}
                defaultTitle={row.originalName}
                publication={row.publication}
                clientSubmission={row.portalSource}
              />
            </div>
          ))}
        </details>
      )}
      <div className="op-section-heading">
        <h2>Review & upload trail</h2>
      </div>
      <History records={await operationHistory(firmId, "document", id)} />
    </>
  );
}
