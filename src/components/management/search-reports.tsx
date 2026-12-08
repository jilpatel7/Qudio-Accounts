import Link from "next/link";
import { headers } from "next/headers";
import { workReport, collectionReport } from "@/server/reports";
import { operationPage } from "@/server/operations/pages";
import {
  ListHeading,
  Pagination,
  EmptyRecords,
  Table,
} from "@/components/operations/list-shell";
import { Input, Badge } from "@/components/ui/controls";
import { RecordPicker } from "@/components/operations/fields";
import { formatOperationDate } from "@/lib/operations";
import { money } from "@/lib/billing";
import type { OperationSearch } from "@/server/operations/reads";
export async function ReportsView({
  firmId,
  search,
}: {
  firmId: string;
  search: OperationSearch;
}) {
  const work = await operationPage(workReport(await headers(), firmId, search)),
    collections = search.view === "collections" && work.canManage,
    base = `/firm/${firmId}/reports`,
    data = collections
      ? await operationPage(collectionReport(await headers(), firmId, search))
      : null,
    query = new URLSearchParams(
      Object.entries(search).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  return (
    <>
      <ListHeading
        eyebrow="PRACTICE REPORTS"
        title="A clearer view of your practice."
        description="Current workload and collections, calculated from actual records and your current permissions."
        action={
          <a
            className="ws-button ws-button-white"
            href={`/api/firm/${firmId}/reports/export?${query}`}
          >
            Export CSV
          </a>
        }
      />
      <section className="ws-panel">
        <div className="cl-directory-tabs">
          <Link href={base} aria-current={!collections ? "page" : undefined}>
            Workload & deadlines
          </Link>
          {work.canManage && (
            <Link
              href={`${base}?view=collections`}
              aria-current={collections ? "page" : undefined}
            >
              Collections & ageing
            </Link>
          )}
        </div>
        <form className="ws-table-toolbar" action={base}>
          <input
            type="hidden"
            name="view"
            value={collections ? "collections" : "work"}
          />
          {!collections && (
            <>
              <label className="op-field">
                From
                <Input name="from" type="date" defaultValue={work.from} />
              </label>
              <label className="op-field">
                To
                <Input name="to" type="date" defaultValue={work.to} />
              </label>
            </>
          )}
          <RecordPicker
            firmId={firmId}
            type="clients"
            name="clientId"
            label="Client (optional)"
            initial={
              typeof search.clientId === "string" && search.clientId
                ? { id: search.clientId, label: "Selected client" }
                : undefined
            }
            optional
          />
          <button className="ws-button ws-button-white">Apply</button>
        </form>
      </section>
      <div className="op-section-heading">
        <p>
          {collections
            ? "Outstanding issued invoices; reversed receipts are excluded."
            : "Dates use the internal target, falling back to the statutory date. Undated work is included."}
        </p>
      </div>
      {data ? (
        <>
          <div className="ca-billing-stats">
            {[
              ["Outstanding", data.summary.outstanding],
              ["Not yet overdue", data.summary.current],
              ["1-30 days overdue", data.summary.days30],
              ["31-60 days overdue", data.summary.days60],
              ["Over 60 days", data.summary.older],
            ].map(([label, value]) => (
              <div className="ws-panel" key={label}>
                <span>{label}</span>
                <strong>{money(Number(value))}</strong>
              </div>
            ))}
          </div>
          <section className="ws-panel">
            {data.records.length ? (
              <Table
                caption="Collections report"
                headings={[
                  "Invoice / client",
                  "Due",
                  "Invoice value",
                  "Received",
                  "Outstanding",
                ]}
              >
                {data.records.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link
                        className="op-record-title"
                        href={`/firm/${firmId}/billing/${r.id}`}
                      >
                        {r.number}
                      </Link>
                      <span className="op-cell-secondary">{r.clientName}</span>
                    </td>
                    <td>{formatOperationDate(r.dueDate)}</td>
                    <td>{money(r.total)}</td>
                    <td>{money(r.paid)}</td>
                    <td>{money(r.balance)}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyRecords
                title="No outstanding invoices."
                description="Issued invoices with unpaid balances appear here."
              />
            )}
            <Pagination base={base} search={search} data={data} />
          </section>
        </>
      ) : (
        <>
          <div className="ca-report-grid">
            {[
              ["Open work", work.summary.open],
              ["Overdue", work.summary.overdue],
              ["In review", work.summary.review],
              ["Blocked", work.summary.blocked],
              ["Unassigned", work.summary.unassigned],
            ].map(([label, value]) => (
              <div className="ws-panel op-card" key={label}>
                <span className="op-muted">{label}</span>
                <h2>{value}</h2>
              </div>
            ))}
          </div>
          <section className="ws-panel">
            {work.records.length ? (
              <Table
                caption="Workload report"
                headings={[
                  "Work / client",
                  "Assignee",
                  "Target / statutory",
                  "Priority",
                  "Status",
                ]}
              >
                {work.records.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link
                        className="op-record-title"
                        href={`/firm/${firmId}/work/${r.id}`}
                      >
                        {r.title}
                      </Link>
                      <span className="op-cell-secondary">
                        {r.clientName} / {r.period}
                      </span>
                    </td>
                    <td>{r.assignee ?? "Unassigned"}</td>
                    <td>
                      {formatOperationDate(r.targetDate)}
                      <span className="op-cell-secondary">
                        {formatOperationDate(r.statutoryDate)}
                      </span>
                    </td>
                    <td>
                      <Badge value={r.priority} />
                    </td>
                    <td>
                      <Badge value={r.status} />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyRecords
                title="No work in this date range."
                description="Adjust the filters or create work from an engagement."
              />
            )}
            <Pagination base={base} search={search} data={work} />
          </section>
        </>
      )}
    </>
  );
}
