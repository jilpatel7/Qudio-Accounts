import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Plus, Search, UserRound, UsersRound } from "lucide-react";
import { clientDirectory } from "@/server/clients/pages";
import type { ClientSearch } from "@/server/clients/reads";
import { ClientTypeFilter } from "@/components/clients/client-type-filter";
import { initials } from "@/components/workspace/modules";
export const metadata: Metadata = { title: "Clients | Qudio Accounts" };
export default async function ClientsPage({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string }>;
  searchParams: Promise<ClientSearch>;
}) {
  const { firmId } = await params,
    data = await clientDirectory(firmId, await searchParams),
    base = `/firm/${firmId}/clients`;
  const link = (status: string, page = 1) =>
    `${base}?${new URLSearchParams({ q: data.query, kind: data.kind, status, page: String(page) })}`;
  const hasClients = data.summary.active + data.summary.archived > 0;
  return (
    <>
      <div className="ws-page-heading">
        <div>
          <span className="ws-eyebrow">YOUR CLIENT DIRECTORY</span>
          <h1>Clients, connected.</h1>
          <p>
            {data.canManage
              ? "Every business, every contact. One clear place to start."
              : "The clients assigned to you, in one place."}
          </p>
        </div>
        {data.canManage && (
          <Link className="ws-button ws-button-primary" href={`${base}/new`}>
            <Plus size={17} />
            Add client
          </Link>
        )}
      </div>
      <section className="ws-panel">
        <div className="cl-directory-tabs">
          {[
            { value: "active", label: "Active", total: data.summary.active },
            {
              value: "archived",
              label: "Archived",
              total: data.summary.archived,
            },
            {
              value: "all",
              label: "All clients",
              total: data.summary.active + data.summary.archived,
            },
          ].map((tab) => (
            <Link
              href={link(tab.value)}
              key={tab.value}
              aria-current={data.status === tab.value ? "page" : undefined}
            >
              {tab.label}
              <span>{tab.total}</span>
            </Link>
          ))}
        </div>
        <form
          key={JSON.stringify([data.query, data.kind, data.status])}
          className="ws-table-toolbar"
          method="get"
          action={base}
        >
          <input type="hidden" name="status" value={data.status} />
          <div className="ws-table-search">
            <Search size={17} />
            <label className="ws-visually-hidden" htmlFor="client-search">
              Search clients by name, PAN or GSTIN
            </label>
            <input
              id="client-search"
              name="q"
              placeholder="Search name, PAN or GSTIN"
              defaultValue={data.query}
              maxLength={100}
            />
          </div>
          <ClientTypeFilter value={data.kind} />
          <button className="ws-button ws-button-white" type="submit">
            Apply
          </button>
          {(data.query || data.kind) && (
            <Link className="ws-clear-filter" href={base}>
              Clear
            </Link>
          )}
        </form>
        {data.records.length ? (
          <div className="ws-table-wrap">
            <table className="ws-table cl-directory-table">
              <caption className="ws-visually-hidden">Client directory</caption>
              <thead>
                <tr>
                  <th scope="col">Client</th>
                  <th scope="col">Type</th>
                  <th scope="col">Primary contact</th>
                  <th scope="col">Status</th>
                  <th scope="col">Updated</th>
                </tr>
              </thead>
              <tbody>
                {data.records.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <Link
                        className="ws-table-person"
                        href={`${base}/${record.id}`}
                      >
                        <span className="ws-firm-avatar">
                          {initials(record.name)}
                        </span>
                        <span>
                          <strong>{record.name}</strong>
                          <small>
                            {record.pan
                              ? `PAN ${record.pan}`
                              : "View client profile"}
                          </small>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <span className="cl-kind">
                        {record.kind === "business" ? (
                          <Building2 size={14} />
                        ) : (
                          <UserRound size={14} />
                        )}
                        {record.kind === "business" ? "Business" : "Individual"}
                      </span>
                    </td>
                    <td>
                      <span className="cl-table-contact">
                        {record.contactName || "Not added"}
                      </span>
                      {record.contactEmail && (
                        <small className="cl-table-email">
                          {record.contactEmail}
                        </small>
                      )}
                    </td>
                    <td>
                      <span
                        className={`ws-role-badge ${record.archivedAt ? "" : "is-owner"}`}
                      >
                        {record.archivedAt ? "Archived" : "Active"}
                      </span>
                    </td>
                    <td className="ws-table-date">
                      {new Intl.DateTimeFormat("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: data.timeZone,
                      }).format(record.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="cl-empty">
            <span className="cl-empty-icon">
              <UsersRound size={33} />
            </span>
            <h2>
              {!hasClients
                ? data.canManage
                  ? "Your first client starts here."
                  : "No client assignments yet."
                : "No clients in this view."}
            </h2>
            <p>
              {!hasClients
                ? data.canManage
                  ? "Add a client profile, then bring their contacts and work together."
                  : "An owner or admin can assign client access to you."
                : "Try a different search, type or status filter."}
            </p>
            {!hasClients && data.canManage ? (
              <Link
                className="ws-button ws-button-primary"
                href={`${base}/new`}
              >
                <Plus size={16} />
                Add your first client
              </Link>
            ) : (
              hasClients && (
                <Link
                  href={`${base}?status=all`}
                  className="ws-button ws-button-white"
                >
                  View all clients
                </Link>
              )
            )}
          </div>
        )}
        {data.total > 0 && (
          <div className="ws-table-footer">
            <span>
              {(data.page - 1) * 20 + 1}-{Math.min(data.page * 20, data.total)}{" "}
              of {data.total} clients
            </span>
            <div>
              {data.page > 1 && (
                <Link href={link(data.status, data.page - 1)}>Previous</Link>
              )}
              <span>
                Page {data.page} of {data.pages}
              </span>
              {data.page < data.pages && (
                <Link href={link(data.status, data.page + 1)}>Next</Link>
              )}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
