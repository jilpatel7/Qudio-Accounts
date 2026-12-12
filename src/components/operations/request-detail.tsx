import Link from "next/link";
import { headers } from "next/headers";
import { getDatabase } from "@/server/db";
import { requireDocumentRequest } from "@/server/operations/access";
import { requestProgress } from "@/server/operations/requests";
import { operationPage } from "@/server/operations/pages";
import type { OperationSearch } from "@/server/operations/reads";
import { formatOperationDate } from "@/lib/operations";
import { Badge } from "@/components/ui/controls";
import { RequestForm } from "./request-form";
import { StatusAction, UploadForm } from "./actions";
import { DetailHeader, Details, Detail, ArchivedNotice } from "./detail-shell";
import { FileList } from "./directories";
import { PublicationPanel } from "@/components/portal/publication-panel";
export async function RequestDetail({
  firmId,
  id,
  search,
}: {
  firmId: string;
  id: string;
  search: OperationSearch;
}) {
  const context = await operationPage(
      requireDocumentRequest(await headers(), firmId, id),
    ),
    row = context.request,
    work = context.record,
    base = `/firm/${firmId}`,
    readOnly =
      !!context.clientArchivedAt ||
      ["completed", "cancelled"].includes(work.status);
  const progress = await requestProgress(getDatabase(), firmId, id),
    editable = !readOnly && row.status === "open";
  return (
    <>
      <DetailHeader
        back={`${base}/work/${work.id}`}
        backLabel="Back to work"
        eyebrow="DOCUMENT REQUEST"
        title={row.title}
        subtitle={
          <>
            <Link href={`${base}/clients/${row.clientId}`}>
              {context.clientName}
            </Link>
            <Badge value={row.status} />
            <span>{row.required ? "Required for completion" : "Optional"}</span>
          </>
        }
        actions={
          editable && (
            <RequestForm
              key={`${id}:${row.version}`}
              firmId={firmId}
              workId={work.id}
              record={row}
              canReview={context.canReview}
            />
          )
        }
      />
      <ArchivedNotice archived={!!context.clientArchivedAt} />
      {context.canManage && !context.clientArchivedAt && (
        <PublicationPanel
          firmId={firmId}
          clientId={row.clientId}
          kind="request"
          resourceId={id}
          defaultTitle={row.title}
        />
      )}
      <section className="ws-panel op-card op-request-summary">
        <div>
          <h2>What we need</h2>
          <p className="op-prose">
            {row.instructions || "No additional instructions."}
          </p>
          <Details>
            <Detail label="Work">
              <Link href={`${base}/work/${work.id}`}>
                {work.title} / {work.period}
              </Link>
            </Detail>
            <Detail label="Due date">{formatOperationDate(row.dueDate)}</Detail>
          </Details>
        </div>
        <div className="op-request-progress">
          <span className="ws-eyebrow">REVIEW PROGRESS</span>
          <strong>
            {progress.accepted}
            <span> / {row.minimumFiles}</span>
          </strong>
          <p>Minimum accepted files</p>
          <progress
            max={row.minimumFiles}
            value={Math.min(progress.accepted, row.minimumFiles)}
          />
          <p className="op-hint">
            {progress.total} uploaded &middot; {progress.pending} pending
            &middot; {progress.replacement} need replacement
          </p>
          <div className="op-action-row">
            {editable && (
              <UploadForm
                firmId={firmId}
                workId={work.id}
                requestId={id}
                kind="support"
              />
            )}
            {!readOnly && context.canReview && (
              <StatusAction
                endpoint={`/api/firm/${firmId}/documents/requests/${id}/status`}
                version={row.version}
                value={row.status === "open" ? "closed" : "open"}
                label={
                  row.status === "open" ? "Close request" : "Reopen request"
                }
              />
            )}
          </div>
        </div>
      </section>
      <div className="op-section-heading">
        <div>
          <h2>Submitted files</h2>
          <p>Each file keeps its versions and review history.</p>
        </div>
      </div>
      <section className="ws-panel">
        <FileList
          firmId={firmId}
          base={`${base}/documents/requests/${id}`}
          search={{
            ...search,
            requestId: id,
            workId: work.id,
            clientId: row.clientId,
          }}
        />
      </section>
    </>
  );
}
