import Link from "next/link";
import { headers } from "next/headers";
import { requireEngagement } from "@/server/operations/access";
import { operationPage } from "@/server/operations/pages";
import { operationHistory } from "@/server/operations/details";
import type { OperationSearch } from "@/server/operations/reads";
import { cadences, categories, formatOperationDate } from "@/lib/operations";
import { Badge } from "@/components/ui/controls";
import { EngagementForm } from "./engagement-form";
import { WorkForm } from "./work-form";
import { StatusAction } from "./actions";
import { DetailHeader, Details, Detail, ArchivedNotice } from "./detail-shell";
import { WorkDirectory } from "./directories";
import { History } from "./list-shell";
export async function EngagementDetail({
  firmId,
  id,
  search,
}: {
  firmId: string;
  id: string;
  search: OperationSearch;
}) {
  const context = await operationPage(
      requireEngagement(await headers(), firmId, id),
    ),
    row = context.record,
    base = `/firm/${firmId}`;
  const editable = context.canManage && !context.clientArchivedAt,
    events = await operationHistory(firmId, "engagement", id);
  return (
    <>
      <DetailHeader
        back={`${base}/engagements`}
        backLabel="All engagements"
        eyebrow="CLIENT ENGAGEMENT"
        title={row.name}
        subtitle={
          <>
            <Link href={`${base}/clients/${row.clientId}`}>
              {context.clientName}
            </Link>
            <Badge value={row.status} />
          </>
        }
        actions={
          editable &&
          row.status !== "closed" && (
            <EngagementForm
              key={`${id}:${row.version}`}
              firmId={firmId}
              clientId={row.clientId}
              record={row}
            />
          )
        }
      />
      <ArchivedNotice archived={!!context.clientArchivedAt} />
      <div className="op-detail-grid">
        <section className="ws-panel op-card">
          <h2>Service scope</h2>
          <p className="op-prose">
            {row.description || "No scope notes added yet."}
          </p>
          <Details>
            <Detail label="Category">
              {categories[row.category as keyof typeof categories]}
            </Detail>
            <Detail label="Frequency">
              {cadences[row.cadence as keyof typeof cadences]}
            </Detail>
            <Detail label="Starts on">
              {formatOperationDate(row.startsOn)}
            </Detail>
            <Detail label="Ends on">{formatOperationDate(row.endsOn)}</Detail>
          </Details>
          <p className="op-hint">
            Create each work occurrence explicitly. Frequency records the
            service agreement.
          </p>
          {editable && (
            <div className="op-action-row">
              {row.status === "active" && (
                <StatusAction
                  endpoint={`/api/firm/${firmId}/engagements/${id}/status`}
                  version={row.version}
                  value="paused"
                  label="Pause engagement"
                />
              )}
              {row.status !== "active" && (
                <StatusAction
                  endpoint={`/api/firm/${firmId}/engagements/${id}/status`}
                  version={row.version}
                  value="active"
                  label={
                    row.status === "closed"
                      ? "Reopen engagement"
                      : "Resume engagement"
                  }
                />
              )}
              {row.status !== "closed" && (
                <StatusAction
                  endpoint={`/api/firm/${firmId}/engagements/${id}/status`}
                  version={row.version}
                  value="closed"
                  label="Close engagement"
                />
              )}
            </div>
          )}
        </section>
        <History records={events} />
      </div>
      <div className="op-section-heading">
        <div>
          <h2>Connected work</h2>
          <p>Each period or assignment has its own progress and documents.</p>
        </div>
        {editable && row.status === "active" && (
          <WorkForm
            firmId={firmId}
            clientId={row.clientId}
            engagementId={id}
            engagementName={row.name}
            assignee={{
              id: context.account.user.id,
              label: context.account.user.name,
            }}
          />
        )}
      </div>
      <WorkDirectory
        firmId={firmId}
        engagementId={id}
        clientId={row.clientId}
        search={search}
        embedded
      />
    </>
  );
}
