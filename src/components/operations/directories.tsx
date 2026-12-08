import Link from "next/link";
import { headers } from "next/headers";
import {
  listEngagements,
  listWork,
  listRequests,
  listDocuments,
  type OperationSearch,
} from "@/server/operations/reads";
import { operationPage } from "@/server/operations/pages";
import { firmPageContext } from "@/server/page-access";
import { clientPageContext } from "@/server/clients/pages";
import { Badge } from "@/components/ui/controls";
import {
  cadences,
  engagementStatuses,
  workStatuses,
  priorities,
  reviewStatuses,
  formatOperationDate,
  todayInZone,
} from "@/lib/operations";
import { EngagementForm } from "./engagement-form";
import { WorkForm } from "./work-form";
import { RequestForm } from "./request-form";
import {
  ListHeading,
  ListFilters,
  EmptyRecords,
  Pagination,
  Table,
  pageLink,
  fileSize,
} from "./list-shell";
import { SelectField } from "./fields";
async function directoryContext(firmId: string, clientId?: string) {
  const context = await firmPageContext(firmId);
  const client = clientId ? await clientPageContext(firmId, clientId) : null;
  return {
    context,
    canManage:
      ["owner", "admin"].includes(context.workspace.role) &&
      !client?.client.archivedAt,
    archived: !!client?.client.archivedAt,
  };
}
export async function EngagementDirectory({
  firmId,
  search,
  clientId,
}: {
  firmId: string;
  search: OperationSearch;
  clientId?: string;
}) {
  const { canManage } = await directoryContext(firmId, clientId),
    query = clientId ? { ...search, clientId } : search;
  const data = await operationPage(
      listEngagements(await headers(), firmId, query),
    ),
    base = `/firm/${firmId}${clientId ? `/clients/${clientId}` : ""}/engagements`;
  return (
    <>
      <ListHeading
        eyebrow="ENGAGEMENTS"
        title={
          clientId
            ? "Services for this client."
            : "Every service. A clear scope."
        }
        description="Connect services to clients, then turn each period into work."
        action={
          canManage && <EngagementForm firmId={firmId} clientId={clientId} />
        }
      />
      <section className="ws-panel">
        <ListFilters
          base={base}
          search={query}
          clientFilter={!clientId ? firmId : undefined}
          statuses={engagementStatuses}
          extras={!clientId && <ArchiveFilter value={search.includeArchived} />}
        />
        {data.records.length ? (
          <Table
            caption="Engagements"
            headings={["Engagement", "Client", "Frequency", "Starts", "Status"]}
          >
            {data.records.map((row) => (
              <tr key={row.id}>
                <td>
                  <Link
                    className="op-record-title"
                    href={`/firm/${firmId}/engagements/${row.id}`}
                  >
                    {row.name}
                  </Link>
                  <span className="op-cell-secondary">{row.category}</span>
                </td>
                <td>
                  <Link href={`/firm/${firmId}/clients/${row.clientId}`}>
                    {row.clientName}
                  </Link>
                </td>
                <td>{cadences[row.cadence as keyof typeof cadences]}</td>
                <td>{formatOperationDate(row.startsOn)}</td>
                <td>
                  <Badge value={row.status} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyRecords
            title="No engagements here yet."
            description="Add a service for an active client, or adjust your filters."
          />
        )}
        <Pagination base={base} search={query} data={data} />
      </section>
    </>
  );
}
export async function WorkDirectory({
  firmId,
  search,
  clientId,
  engagementId,
  embedded = false,
}: {
  firmId: string;
  search: OperationSearch;
  clientId?: string;
  engagementId?: string;
  embedded?: boolean;
}) {
  const { context, canManage } = await directoryContext(firmId, clientId),
    query = {
      ...search,
      ...(clientId ? { clientId } : {}),
      ...(engagementId ? { engagementId } : {}),
    };
  const data = await operationPage(listWork(await headers(), firmId, query)),
    base =
      engagementId && embedded
        ? `/firm/${firmId}/engagements/${engagementId}`
        : `/firm/${firmId}${clientId ? `/clients/${clientId}` : ""}/work`,
    today = todayInZone(context.workspace.timeZone);
  return (
    <>
      {!embedded && (
        <ListHeading
          eyebrow="WORK & TASKS"
          title={
            clientId
              ? "Work, connected to this client."
              : "The next step, made clear."
          }
          description="Prepare, review and complete. Keep ownership and deadlines in view."
          action={
            canManage && (
              <WorkForm
                firmId={firmId}
                clientId={clientId}
                assignee={{
                  id: context.account.user.id,
                  label: context.account.user.name,
                }}
              />
            )
          }
        />
      )}
      <section className="ws-panel">
        <ListFilters
          base={base}
          search={query}
          clientFilter={!clientId ? firmId : undefined}
          statuses={workStatuses}
          extras={
            <>
              <SelectField
                name="priority"
                label="Priority"
                value={
                  typeof search.priority === "string" ? search.priority : "all"
                }
                options={{ all: "All priorities", ...priorities }}
              />
              <SelectField
                name="due"
                label="Target"
                value={typeof search.due === "string" ? search.due : "all"}
                options={{ all: "Any target", overdue: "Overdue" }}
              />
              <label className="op-checkbox">
                <input
                  name="mine"
                  type="checkbox"
                  value="true"
                  defaultChecked={search.mine === "true"}
                />{" "}
                Assigned to me
              </label>
              {!clientId && <ArchiveFilter value={search.includeArchived} />}
            </>
          }
        />
        {data.records.length ? (
          <Table
            caption="Work items"
            headings={[
              "Work / period",
              "Client",
              "Assignee",
              "Target",
              "Priority",
              "Status",
            ]}
          >
            {data.records.map((row) => (
              <tr key={row.id}>
                <td>
                  <Link
                    className="op-record-title"
                    href={`/firm/${firmId}/work/${row.id}`}
                  >
                    {row.title}
                  </Link>
                  <span className="op-cell-secondary">
                    {row.period} &middot; {row.engagementName}
                  </span>
                </td>
                <td>{row.clientName}</td>
                <td>
                  {row.assigneeName ?? "Unassigned"}
                  {row.reviewerName && (
                    <span className="op-cell-secondary">
                      Review: {row.reviewerName}
                    </span>
                  )}
                </td>
                <td>
                  <span
                    className={
                      row.targetDate &&
                      row.targetDate < today &&
                      !["completed", "cancelled"].includes(row.status)
                        ? "op-overdue"
                        : ""
                    }
                  >
                    {formatOperationDate(row.targetDate)}
                  </span>
                  {row.statutoryDate && (
                    <span className="op-cell-secondary">
                      Statutory: {formatOperationDate(row.statutoryDate)}
                    </span>
                  )}
                </td>
                <td>
                  <Badge value={row.priority} />
                </td>
                <td>
                  <Badge value={row.status}>
                    {workStatuses[row.status as keyof typeof workStatuses]}
                  </Badge>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyRecords
            title="A little breathing room."
            description="No work matches this view. Create work from an active engagement, or adjust the filters."
          />
        )}
        <Pagination base={base} search={query} data={data} />
      </section>
    </>
  );
}
export async function DocumentDirectory({
  firmId,
  search,
  clientId,
}: {
  firmId: string;
  search: OperationSearch;
  clientId?: string;
}) {
  const { archived } = await directoryContext(firmId, clientId),
    files = search.view === "files",
    query = clientId ? { ...search, clientId } : search;
  const base = `/firm/${firmId}${clientId ? `/clients/${clientId}` : ""}/documents`;
  return (
    <>
      <ListHeading
        eyebrow="DOCUMENTS"
        title="Less chasing. Everything together."
        description="Requests, private files and version history, connected to the work they belong to."
        action={
          !archived && <RequestForm firmId={firmId} clientId={clientId} />
        }
      />
      <section className="ws-panel">
        <div className="cl-directory-tabs">
          <Link
            aria-current={!files ? "page" : undefined}
            href={pageLink(base, clientId ? { clientId } : {}, {
              view: "requests",
            })}
          >
            Requests
          </Link>
          <Link
            aria-current={files ? "page" : undefined}
            href={pageLink(base, clientId ? { clientId } : {}, {
              view: "files",
            })}
          >
            Files & versions
          </Link>
        </div>
        {files ? (
          <FileList firmId={firmId} base={base} search={query} />
        ) : (
          <RequestList firmId={firmId} base={base} search={query} />
        )}
      </section>
    </>
  );
}
export async function RequestList({
  firmId,
  search,
  base,
  filtered = true,
}: {
  firmId: string;
  search: OperationSearch;
  base: string;
  filtered?: boolean;
}) {
  const data = await operationPage(
    listRequests(await headers(), firmId, search),
  );
  return (
    <>
      {filtered && (
        <ListFilters
          base={base}
          search={search}
          clientFilter={
            !search.workId && !base.includes("/clients/") ? firmId : undefined
          }
          statuses={{ open: "Open", closed: "Closed" }}
          extras={
            !search.clientId && <ArchiveFilter value={search.includeArchived} />
          }
        />
      )}
      {data.records.length ? (
        <Table
          caption="Document requests"
          headings={["Request", "Work / client", "Accepted", "Due", "Status"]}
        >
          {data.records.map((row) => (
            <tr key={row.id}>
              <td>
                <Link
                  className="op-record-title"
                  href={`/firm/${firmId}/documents/requests/${row.id}`}
                >
                  {row.title}
                </Link>
                <span className="op-cell-secondary">
                  {row.required ? "Required" : "Optional"}
                </span>
              </td>
              <td>
                {row.workTitle}
                <span className="op-cell-secondary">{row.clientName}</span>
              </td>
              <td>
                <span className="op-progress-label">
                  {row.acceptedCount} / {row.minimumFiles} minimum
                </span>
                <span className="op-cell-secondary">
                  {row.fileCount} files uploaded
                </span>
              </td>
              <td>{formatOperationDate(row.dueDate)}</td>
              <td>
                <Badge value={row.status} />
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyRecords
          title="No document requests."
          description="Create a request from a work item to start collecting and reviewing files."
        />
      )}
      <Pagination base={base} search={search} data={data} />
    </>
  );
}
export async function FileList({
  firmId,
  search,
  base,
  filtered = true,
}: {
  firmId: string;
  search: OperationSearch;
  base: string;
  filtered?: boolean;
}) {
  const data = await operationPage(
    listDocuments(await headers(), firmId, search),
  );
  return (
    <>
      {filtered && (
        <ListFilters
          base={base}
          search={search}
          clientFilter={
            !search.workId && !search.requestId && !base.includes("/clients/")
              ? firmId
              : undefined
          }
          statuses={reviewStatuses}
          extras={
            !search.clientId && <ArchiveFilter value={search.includeArchived} />
          }
        />
      )}
      {data.records.length ? (
        <Table
          caption="Private documents"
          headings={["File", "Work / client", "Version", "Review", "Download"]}
        >
          {data.records.map((row) => (
            <tr key={row.id}>
              <td>
                <Link
                  className="op-record-title"
                  href={`/firm/${firmId}/documents/files/${row.id}`}
                >
                  {row.title}
                </Link>
                <span className="op-cell-secondary">
                  {fileSize(row.size)} &middot;{" "}
                  {row.kind === "deliverable"
                    ? "Deliverable"
                    : "Supporting file"}
                </span>
              </td>
              <td>
                {row.workTitle}
                <span className="op-cell-secondary">{row.clientName}</span>
              </td>
              <td>v{row.ordinal}</td>
              <td>
                <Badge value={row.reviewStatus}>
                  {
                    reviewStatuses[
                      row.reviewStatus as keyof typeof reviewStatuses
                    ]
                  }
                </Badge>
              </td>
              <td>
                <a
                  className="op-text-link"
                  href={`/api/firm/${firmId}/documents/files/${row.id}/versions/${row.versionId}/download`}
                >
                  Download
                </a>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyRecords
          title="No files in this view."
          description="Upload supporting files through a document request, or add deliverables to a work item."
        />
      )}
      <Pagination base={base} search={search} data={data} />
    </>
  );
}
function ArchiveFilter({ value }: { value: string | string[] | undefined }) {
  return (
    <label className="op-checkbox">
      <input
        type="checkbox"
        name="includeArchived"
        value="true"
        defaultChecked={value === "true"}
      />{" "}
      Include archived clients
    </label>
  );
}
