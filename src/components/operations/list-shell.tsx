import Link from "next/link";
import { Search, FolderOpen, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { RecordPicker, SelectField } from "./fields";
import type { OperationSearch } from "@/server/operations/reads";
export function pageLink(
  base: string,
  search: OperationSearch,
  updates: Record<string, string>,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...search, ...updates }))
    if (typeof value === "string" && value) query.set(key, value);
  return `${base}?${query}`;
}
export function ListHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="ws-page-heading op-page-heading">
      <div>
        <span className="ws-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="op-heading-actions">{action}</div>}
    </div>
  );
}
export function ListFilters({
  base,
  search,
  statuses,
  extras,
  clientFilter,
}: {
  base: string;
  search: OperationSearch;
  statuses: Record<string, string>;
  extras?: ReactNode;
  clientFilter?: string;
}) {
  return (
    <form
      action={base}
      method="get"
      className="ws-table-toolbar op-filters"
      key={JSON.stringify(search)}
    >
      {[
        "clientId",
        "engagementId",
        "workId",
        "requestId",
        "view",
        "kind",
        "tab",
      ].map(
        (key) =>
          !(clientFilter && key === "clientId") &&
          typeof search[key] === "string" && (
            <input type="hidden" key={key} name={key} value={search[key]} />
          ),
      )}
      <div className="ws-table-search">
        <Search size={17} />
        <input
          name="q"
          aria-label="Search records"
          placeholder="Search by name or client"
          maxLength={100}
          defaultValue={typeof search.q === "string" ? search.q : ""}
        />
      </div>
      {clientFilter && (
        <RecordPicker
          key={String(search.clientId)}
          firmId={clientFilter}
          type="clients"
          name="clientId"
          label="Client"
          optional
          initial={
            typeof search.clientId === "string" && search.clientId
              ? { id: search.clientId, label: "Selected client" }
              : undefined
          }
        />
      )}
      <SelectField
        label="Status"
        name="status"
        value={typeof search.status === "string" ? search.status : "all"}
        options={{ all: "All statuses", ...statuses }}
      />
      {extras}
      <button className="ws-button ws-button-white" type="submit">
        Apply
      </button>
      <Link
        className="op-text-link"
        href={pageLink(
          base,
          Object.fromEntries(
            Object.entries(search).filter(
              ([key]) =>
                [
                  "view",
                  "engagementId",
                  "workId",
                  "requestId",
                  "kind",
                  "tab",
                ].includes(key) ||
                (!clientFilter && key === "clientId"),
            ),
          ),
          {},
        )}
      >
        Reset
      </Link>
    </form>
  );
}
export function EmptyRecords({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="op-empty">
      <span>
        <FolderOpen size={27} strokeWidth={1.5} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
export function Pagination({
  base,
  search,
  data,
  pageParam = "page",
}: {
  base: string;
  search: OperationSearch;
  data: { page: number; pages: number; total: number };
  pageParam?: string;
}) {
  return (
    data.total > 0 && (
      <div className="ws-table-footer">
        <span>
          {(data.page - 1) * 20 + 1}-{Math.min(data.page * 20, data.total)} of{" "}
          {data.total}
        </span>
        <div>
          {data.page > 1 && (
            <Link
              href={pageLink(base, search, {
                [pageParam]: String(data.page - 1),
              })}
            >
              Previous
            </Link>
          )}
          <span>
            Page {data.page} of {data.pages}
          </span>
          {data.page < data.pages && (
            <Link
              href={pageLink(base, search, {
                [pageParam]: String(data.page + 1),
              })}
            >
              Next <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>
    )
  );
}
export function Table({
  headings,
  children,
  caption,
}: {
  headings: string[];
  children: ReactNode;
  caption: string;
}) {
  return (
    <div className="ws-table-wrap">
      <table className="ws-table op-table">
        <caption className="ws-visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {headings.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function History({
  records,
}: {
  records: {
    id: string;
    actor: string | null;
    action: string;
    createdAt: Date;
  }[];
}) {
  return (
    <section className="ws-panel op-card">
      <h2>Recent activity</h2>
      {records.length ? (
        <ol className="op-history">
          {records.map((row) => (
            <li key={row.id}>
              <span className="op-history-dot" />
              <div>
                <strong>
                  {row.action.replaceAll(".", " / ").replaceAll("_", " ")}
                </strong>
                <span>
                  {row.actor ?? "Former team member"}{" "}
                  <span aria-hidden="true">&middot;</span>{" "}
                  {row.createdAt.toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="op-muted">No changes recorded yet.</p>
      )}
      <p className="op-hint">
        Latest 20 events. Times shown in India Standard Time.
      </p>
    </section>
  );
}
export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.ceil(bytes / 1024)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
