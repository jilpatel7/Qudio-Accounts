import Link from "next/link";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import type { PortalContext } from "@/server/portal/access";
import {
  portalList,
  portalSummary,
  portalFiles,
  sharedRequest,
  sharedWork,
} from "@/server/portal/reads";
import {
  portalNotifications,
  portalPreferences,
} from "@/server/portal/notifications";
import { portalBase, portalStatuses } from "@/lib/portal";
import { money } from "@/lib/billing";
import { formatOperationDate } from "@/lib/operations";
import { reviewStatuses } from "@/lib/operations";
import type { OperationSearch } from "@/server/operations/reads";
import { EmailPreference, PortalUpload, ReadNotice } from "./client-actions";

export function PortalPagination({
  base,
  search,
  data,
}: {
  base: string;
  search: OperationSearch;
  data: { page: number; pages: number; total: number };
}) {
  function href(page: number) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(search))
      if (typeof value === "string" && key !== "page") params.set(key, value);
    params.set("page", String(page));
    return `${base}?${params}`;
  }
  return (
    <div className="pt-pagination">
      <span>
        {data.total} records · Page {data.page} of {data.pages}
      </span>
      <div>
        {data.page > 1 && <Link href={href(data.page - 1)}>Previous</Link>}
        {data.page < data.pages && <Link href={href(data.page + 1)}>Next</Link>}
      </div>
    </div>
  );
}
export function PortalHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="pt-heading">
      <span className="pt-eyebrow">YOUR CLIENT SPACE</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}
export function PortalEmpty({
  text = "Your firm has not shared any records here yet.",
}: {
  text?: string;
}) {
  return (
    <div className="pt-empty">
      <h2>You're all caught up.</h2>
      <p>{text}</p>
    </div>
  );
}
type Publication = Awaited<ReturnType<typeof portalList>>["records"][number];
function destination(base: string, row: Publication) {
  return row.workId
    ? `${base}/work/${row.workId}`
    : row.requestId
      ? `${base}/requests/${row.requestId}`
      : row.invoiceId
        ? `${base}/billing/${row.invoiceId}`
        : `/api${base}/files/${row.versionId}/download`;
}
function SharedCards({
  base,
  records,
}: {
  base: string;
  records: Publication[];
}) {
  return (
    <div className="pt-cards">
      {records.map((row) => (
        <Link
          className="pt-card"
          key={row.id}
          href={destination(base, row)}
          prefetch={row.versionId ? false : undefined}
          download={row.versionId ? true : undefined}
        >
          <span className="pt-badge">
            {row.requestId
              ? "Document request"
              : row.invoiceId
                ? "Invoice"
                : row.versionId
                  ? "Shared file"
                  : portalStatuses[
                      row.publicStatus as keyof typeof portalStatuses
                    ]}
          </span>
          <h2>{row.title}</h2>
          {row.summary && <p>{row.summary}</p>}
          {row.invoiceId && row.invoiceTotal !== null && (
            <p>
              {money(row.invoiceTotal)} ·{" "}
              {row.invoiceState === "void"
                ? "Voided"
                : `${money(row.invoiceTotal - row.invoicePaid)} outstanding`}
              {row.invoiceDueDate && (
                <small className="pt-muted">
                  {" "}
                  · Due {formatOperationDate(row.invoiceDueDate)}
                </small>
              )}
            </p>
          )}
          {row.publicDate && (
            <small>{formatOperationDate(row.publicDate)}</small>
          )}
          <span className="pt-card-action">
            {row.versionId ? "Download file ↓" : "View details →"}
          </span>
        </Link>
      ))}
    </div>
  );
}
export async function PortalOverview({ context }: { context: PortalContext }) {
  const base = portalBase(context.firmId, context.clientId),
    [summary, recent] = await Promise.all([
      portalSummary(context),
      portalList(context, "all", {}),
    ]);
  return (
    <>
      <PortalHeading
        title={`Hello, ${context.name}.`}
        description="Your documents, shared work and invoices, together in one place."
      />
      <div className="pt-stats">
        {[
          ["Open requests", summary.requests, "requests"],
          ["Active shared work", summary.work, "work"],
          ["Documents", summary.documents, "documents"],
          ["Outstanding fees", money(summary.outstanding), "billing"],
        ].map(([label, value, section]) => (
          <Link key={label} href={`${base}/${section}`}>
            <span>{label}</span>
            <strong>{value}</strong>
          </Link>
        ))}
      </div>
      <div className="pt-section-heading">
        <h2>Latest from your firm</h2>
        <p>Only records your firm has chosen to share appear here.</p>
      </div>
      {recent.records.length ? (
        <SharedCards base={base} records={recent.records.slice(0, 6)} />
      ) : (
        <PortalEmpty />
      )}
    </>
  );
}
export async function PortalDirectory({
  context,
  section,
  search,
}: {
  context: PortalContext;
  section: string;
  search: OperationSearch;
}) {
  const base = portalBase(context.firmId, context.clientId),
    data = await portalList(context, section, search);
  const title =
    section === "requests"
      ? "What your firm needs."
      : section === "billing"
        ? "Your invoices."
        : "Your work, at a glance.";
  return (
    <>
      <PortalHeading
        title={title}
        description={
          section === "requests"
            ? "Open a request to securely send documents and follow their review."
            : section === "billing"
              ? "View published invoices and payments recorded by your firm."
              : "Follow the progress and dates your firm shares with you."
        }
      />
      <FilterToolbar
        key={typeof search.q === "string" ? search.q : ""}
        action={`${base}/${section}`}
        resetHref={`${base}/${section}`}
        submitLabel="Search"
        search={{ value: typeof search.q === "string" ? search.q : "", label: "Search shared records", placeholder: "Search shared records..." }}
      />
      {data.records.length ? (
        <SharedCards base={base} records={data.records} />
      ) : (
        <PortalEmpty />
      )}
      <PortalPagination
        base={`${base}/${section}`}
        search={search}
        data={data}
      />
    </>
  );
}
export async function PortalFileList({
  context,
  requestId = null,
  search,
  writable = false,
}: {
  context: PortalContext;
  requestId?: string | null;
  search: OperationSearch;
  writable?: boolean;
}) {
  const base = portalBase(context.firmId, context.clientId),
    data = await portalFiles(context, requestId, search);
  return (
    <>
      {data.records.length ? (
        <div className="pt-file-list">
          {data.records.map((row) => (
            <article key={row.id} className="pt-card">
              <div className="pt-file-top">
                <div>
                  <h3>{row.name}</h3>
                  <p className="pt-muted">
                    Version {row.ordinal} · {Math.ceil(row.size / 1024)} KB ·{" "}
                    {row.portalSource
                      ? "Client submission"
                      : "Shared by your firm"}
                  </p>
                </div>
                <a
                  className="pt-button pt-button-light"
                  href={`/api${base}/files/${row.id}/download`}
                >
                  Download
                </a>
              </div>
              <span className="pt-badge">
                {
                  reviewStatuses[
                    row.reviewStatus as keyof typeof reviewStatuses
                  ]
                }
              </span>
              {row.feedback && (
                <p className="pt-feedback">
                  Message from your firm: {row.feedback}
                </p>
              )}
              {row.requestId && !requestId && (
                <Link href={`${base}/requests/${row.requestId}`}>
                  View document request →
                </Link>
              )}
              {writable &&
                row.portalSource &&
                row.reviewStatus === "replacement_requested" &&
                row.canReplace && (
                  <PortalUpload
                    endpoint={`/api${base}/requests/${requestId}/upload`}
                    documentId={row.documentId}
                    expectedVersion={row.ordinal}
                  />
                )}
            </article>
          ))}
        </div>
      ) : (
        <PortalEmpty text="No documents have been submitted or shared in this view." />
      )}
      <PortalPagination
        base={requestId ? `${base}/requests/${requestId}` : `${base}/documents`}
        search={search}
        data={data}
      />
    </>
  );
}
export async function PortalRequestDetail({
  context,
  id,
  search,
}: {
  context: PortalContext;
  id: string;
  search: OperationSearch;
}) {
  const row = await sharedRequest(context, id),
    writable = row.acceptsUploads,
    base = portalBase(context.firmId, context.clientId);
  return (
    <>
      <Link className="pt-back" href={`${base}/requests`}>
        ← All requests
      </Link>
      <PortalHeading
        title={row.title}
        description={
          row.instructions ?? "Share the documents requested by your firm."
        }
      />
      <div className="pt-info">
        <span className="pt-badge">
          {row.status === "closed" ? "Request closed" : "Request open"}
        </span>
        {row.dueDate && <span>Due {formatOperationDate(row.dueDate)}</span>}
        <span>
          At least {row.minimumFiles} accepted{" "}
          {row.minimumFiles === 1 ? "file" : "files"} required
        </span>
      </div>
      {writable ? (
        <section className="pt-card">
          <h2>Send your documents</h2>
          <p>
            Uploads go to your firm for review. Your firm closes the request
            after checking the documents.
          </p>
          <PortalUpload endpoint={`/api${base}/requests/${id}/upload`} />
        </section>
      ) : (
        <p className="pt-feedback">
          This request is read-only. Contact your firm if another document is
          needed.
        </p>
      )}
      <div className="pt-section-heading">
        <h2>Submitted and shared files</h2>
        <p>
          Each version keeps its review status. New versions are supplied when a
          replacement is requested.
        </p>
      </div>
      <PortalFileList
        context={context}
        requestId={id}
        search={search}
        writable={writable}
      />
    </>
  );
}
export async function PortalWorkDetail({
  context,
  id,
}: {
  context: PortalContext;
  id: string;
}) {
  const row = await sharedWork(context, id),
    base = portalBase(context.firmId, context.clientId);
  return (
    <>
      <Link className="pt-back" href={`${base}/work`}>
        ← All shared work
      </Link>
      <PortalHeading title={row.title} description={row.period} />
      <section className="pt-card">
        <span className="pt-badge">
          {portalStatuses[row.status as keyof typeof portalStatuses]}
        </span>
        <p className="pt-prose">
          {row.summary ?? "Your firm will post progress here."}
        </p>
        {row.date && <p>Shared date: {formatOperationDate(row.date)}</p>}
        <p className="pt-muted">This is the progress published by your firm.</p>
      </section>
    </>
  );
}
export async function PortalUpdates({
  context,
  search,
}: {
  context: PortalContext;
  search: OperationSearch;
}) {
  const base = portalBase(context.firmId, context.clientId),
    data = await portalNotifications(
      context,
      typeof search.page === "string" ? search.page : undefined,
    ),
    enabled = await portalPreferences(context);
  return (
    <>
      <PortalHeading
        title="Updates from your firm."
        description="New requests, shared progress, file feedback and published invoices."
      />
      <section className="pt-card">
        <EmailPreference
          endpoint={`/api${base}/preferences`}
          enabled={enabled}
        />
        <p className="pt-muted">
          Email updates start off. This preference applies to your access to
          this business.
        </p>
      </section>
      <div className="pt-file-list">
        {data.records.map((row) => (
          <article className="pt-card" key={row.id}>
            <span className="pt-badge">
              {row.readAt ? "Read" : "New update"}
            </span>
            <h2>
              <Link href={`${base}/updates/${row.publicationId}`}>
                {row.title}
              </Link>
            </h2>
            <p className="pt-muted">
              {row.createdAt.toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}
            </p>
            {!row.readAt && (
              <ReadNotice
                endpoint={`/api${base}/notifications/${row.id}/read`}
              />
            )}
          </article>
        ))}
      </div>
      {!data.records.length && (
        <PortalEmpty text="Updates will appear when your firm publishes content for you." />
      )}
      <PortalPagination
        base={`${base}/notifications`}
        search={search}
        data={data}
      />
    </>
  );
}
