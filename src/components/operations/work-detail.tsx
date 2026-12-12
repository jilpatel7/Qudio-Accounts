import Link from "next/link";
import { headers } from "next/headers";
import { requireWork } from "@/server/operations/access";
import { operationPage } from "@/server/operations/pages";
import { operationHistory, workPeople } from "@/server/operations/details";
import type { OperationSearch } from "@/server/operations/reads";
import {
  allowedWorkTransition,
  workStatuses,
  formatOperationDate,
} from "@/lib/operations";
import { Badge } from "@/components/ui/controls";
import { WorkForm } from "./work-form";
import { RequestForm } from "./request-form";
import { NotesForm, StatusAction, UploadForm } from "./actions";
import { DetailHeader, Details, Detail, ArchivedNotice } from "./detail-shell";
import { RequestList, FileList } from "./directories";
import { History } from "./list-shell";
import { PublicationPanel } from "@/components/portal/publication-panel";
export async function WorkDetail({
  firmId,
  id,
  search,
}: {
  firmId: string;
  id: string;
  search: OperationSearch;
}) {
  const context = await operationPage(requireWork(await headers(), firmId, id)),
    row = context.record,
    base = `/firm/${firmId}`,
    page = `${base}/work/${id}`,
    readOnly =
      !!context.clientArchivedAt ||
      ["completed", "cancelled"].includes(row.status);
  const people = await workPeople([row.assigneeId, row.reviewerId]),
    assignee = people.find((p) => p.id === row.assigneeId),
    reviewer = people.find((p) => p.id === row.reviewerId);
  const tab =
    search.tab === "deliverables"
      ? "deliverables"
      : search.tab === "activity"
        ? "activity"
        : "requests";
  const actions = (Object.keys(workStatuses) as (keyof typeof workStatuses)[])
    .filter((status) => allowedWorkTransition(row.status, status))
    .filter((status) => {
      if (
        status === "cancelled" ||
        ["completed", "cancelled"].includes(row.status)
      )
        return context.canManage;
      if (status === "completed")
        return (
          context.canReview && (!row.reviewerId || row.status === "in_review")
        );
      if (status === "in_progress")
        return (
          context.canPrepare ||
          (row.status === "in_review" && context.canReview)
        );
      return context.canPrepare;
    });
  return (
    <>
      <DetailHeader
        back={`${base}/work`}
        backLabel="All work"
        eyebrow="WORK & TASKS"
        title={row.title}
        subtitle={
          <>
            <Link href={`${base}/clients/${row.clientId}`}>
              {context.clientName}
            </Link>
            <span>{row.period}</span>
            <Badge value={row.status}>
              {workStatuses[row.status as keyof typeof workStatuses]}
            </Badge>
          </>
        }
        actions={
          !readOnly &&
          context.canManage && (
            <WorkForm
              key={`${id}:${row.version}`}
              firmId={firmId}
              clientId={row.clientId}
              engagementId={row.engagementId}
              engagementName={context.engagementName}
              record={row}
              assignee={assignee}
              reviewer={reviewer}
            />
          )
        }
      />
      <ArchivedNotice archived={!!context.clientArchivedAt} />
      {context.canManage && !context.clientArchivedAt && (
        <PublicationPanel
          firmId={firmId}
          clientId={row.clientId}
          kind="work"
          resourceId={id}
          defaultTitle={row.title}
        />
      )}
      <div className="op-detail-grid">
        <section className="ws-panel op-card">
          <h2>Ownership & timing</h2>
          <Details>
            <Detail label="Engagement">
              <Link href={`${base}/engagements/${row.engagementId}`}>
                {context.engagementName}
              </Link>
            </Detail>
            <Detail label="Assignee">{assignee?.label ?? "Unassigned"}</Detail>
            <Detail label="Reviewer">
              {reviewer?.label ?? "Firm manager"}
            </Detail>
            <Detail label="Priority">
              <Badge value={row.priority} />
            </Detail>
            <Detail label="Internal target">
              {formatOperationDate(row.targetDate)}
            </Detail>
            <Detail label="Statutory due">
              {formatOperationDate(row.statutoryDate)}
            </Detail>
          </Details>
          {!context.clientArchivedAt && (
            <div className="op-action-row">
              {actions.map((status) => (
                <StatusAction
                  key={`${row.version}:${status}`}
                  endpoint={`/api/firm/${firmId}/work/${id}/status`}
                  version={row.version}
                  value={status}
                  label={
                    {
                      in_progress:
                        row.status === "in_review"
                          ? "Return to preparation"
                          : row.status === "completed"
                            ? "Reopen work"
                            : "Start work",
                      todo: "Reopen work",
                      blocked: "Mark blocked",
                      in_review: "Submit for review",
                      completed: "Complete work",
                      cancelled: "Cancel work",
                    }[status] ?? status
                  }
                />
              ))}
            </div>
          )}
        </section>
        <section className="ws-panel op-card">
          <div className="op-card-heading">
            <h2>Internal notes</h2>
            {!readOnly && (
              <NotesForm
                key={`${id}:${row.version}`}
                firmId={firmId}
                workId={id}
                version={row.version}
                notes={row.internalNotes}
              />
            )}
          </div>
          <p className="op-prose">
            {row.internalNotes ||
              "Keep preparation notes and handover details here."}
          </p>
          <p className="op-hint">Visible to authorized staff in your firm.</p>
        </section>
      </div>
      <div className="op-section-heading">
        <div>
          <h2>Documents & progress</h2>
          <p>
            Collect supporting files, review them, then keep the final
            deliverables here.
          </p>
        </div>
        <div className="op-heading-actions">
          {!readOnly && (
            <RequestForm
              firmId={firmId}
              workId={id}
              canReview={context.canReview}
            />
          )}
          {!context.clientArchivedAt &&
            row.status !== "cancelled" &&
            (row.status !== "completed" || context.canReview) && (
              <UploadForm firmId={firmId} workId={id} kind="deliverable" />
            )}
        </div>
      </div>
      <section className="ws-panel">
        <div className="cl-directory-tabs">
          {["requests", "deliverables", "activity"].map((value) => (
            <Link
              key={value}
              href={`${page}?tab=${value}`}
              aria-current={tab === value ? "page" : undefined}
            >
              {value === "requests"
                ? "Document requests"
                : value === "deliverables"
                  ? "Deliverables"
                  : "Activity"}
            </Link>
          ))}
        </div>
        {tab === "requests" ? (
          <RequestList
            firmId={firmId}
            base={page}
            search={{ ...search, workId: id, clientId: row.clientId }}
          />
        ) : tab === "deliverables" ? (
          <FileList
            firmId={firmId}
            base={page}
            search={{
              ...search,
              kind: "deliverable",
              workId: id,
              clientId: row.clientId,
              tab: "deliverables",
            }}
          />
        ) : (
          <History records={await operationHistory(firmId, "work", id)} />
        )}
      </section>
    </>
  );
}
