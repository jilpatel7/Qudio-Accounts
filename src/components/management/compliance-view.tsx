import Link from "next/link";
import { headers } from "next/headers";
import { complianceCalendar, deadlineDetails } from "@/server/compliance";
import { operationPage } from "@/server/operations/pages";
import { Badge, Input } from "@/components/ui/controls";
import {
  ListHeading,
  Table,
  Pagination,
  EmptyRecords,
  History,
} from "@/components/operations/list-shell";
import {
  DetailHeader,
  Details,
  Detail,
  ArchivedNotice,
} from "@/components/operations/detail-shell";
import { operationHistory } from "@/server/operations/details";
import { formatOperationDate } from "@/lib/operations";
import type { OperationSearch } from "@/server/operations/reads";
import { DeadlineForm } from "./deadline-form";
export async function ComplianceView({
  firmId,
  search,
  clientId,
}: {
  firmId: string;
  search: OperationSearch;
  clientId?: string;
}) {
  const data = await operationPage(
      complianceCalendar(await headers(), firmId, {
        ...search,
        ...(clientId ? { clientId } : {}),
      }),
    ),
    base = `/firm/${firmId}${clientId ? `/clients/${clientId}` : ""}/compliance`,
    root = `/firm/${firmId}`,
    first = new Date(data.month + "-01T00:00:00Z"),
    days = new Date(
      first.getUTCFullYear(),
      first.getUTCMonth() + 1,
      0,
    ).getUTCDate(),
    offset = (first.getUTCDay() + 6) % 7,
    trailingDays = (7 - ((offset + days) % 7)) % 7,
    href = (id: string, source: string) =>
      source === "filing" ? `${root}/compliance/${id}` : `${root}/work/${id}`;
  return (
    <>
      <ListHeading
        eyebrow="COMPLIANCE CALENDAR"
        title="Every deadline, in view."
        description="Filing milestones, work deadlines and internal targets. Dates are maintained by your firm."
        action={
          data.canManage && <DeadlineForm firmId={firmId} clientId={clientId} />
        }
      />
      <section className="ws-panel">
        <div className="cl-directory-tabs">
          <Link
            href={`${base}?month=${data.month}`}
            aria-current={data.calendar ? "page" : undefined}
          >
            Month
          </Link>
          <Link
            href={`${base}?month=${data.month}&view=list`}
            aria-current={!data.calendar ? "page" : undefined}
          >
            List
          </Link>
        </div>
        <form action={base} className="ws-table-toolbar">
          <label className="op-field">
            Month
            <Input
              name="month"
              type="month"
              defaultValue={data.month}
              required
            />
          </label>
          <input
            type="hidden"
            name="view"
            value={data.calendar ? "month" : "list"}
          />
          <button className="ws-button ws-button-white">Show month</button>
          <span className="op-muted">
            {data.total} events &middot; Filing / statutory / internal target
          </span>
        </form>
        {data.calendar ? (
          <>
            <div className="ca-calendar-scroll">
              <div className="ca-calendar">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                  (day) => (
                    <div className="ca-weekday" key={day}>
                      {day}
                    </div>
                  ),
                )}
                {Array.from({ length: offset }, (_, i) => (
                  <div
                    key={`leading-${i}`}
                    className="ca-day ca-day-empty"
                    aria-hidden="true"
                  />
                ))}
                {Array.from({ length: days }, (_, i) => {
                  const date = `${data.month}-${String(i + 1).padStart(2, "0")}`,
                    events = data.records.filter((e) => e.date === date);
                  return (
                    <div
                      className={`ca-day ${date === data.today ? "ca-today" : ""}`}
                      key={date}
                    >
                      <span>{i + 1}</span>
                      {events.map((event) => (
                        <Link
                          className={`ca-calendar-event ca-event-${event.source}`}
                          key={event.source + event.id}
                          href={href(event.id, event.source)}
                        >
                          <strong>{event.title}</strong>
                          <small>
                            {event.clientName} / {event.source}
                          </small>
                        </Link>
                      ))}
                    </div>
                  );
                })}
                {Array.from({ length: trailingDays }, (_, i) => (
                  <div
                    key={`trailing-${i}`}
                    className="ca-day ca-day-empty"
                    aria-hidden="true"
                  />
                ))}
              </div>
            </div>
            {data.total > 500 && (
              <p className="op-notice">
                Showing the first 500 events. Use the paginated list to see
                every event.
              </p>
            )}
          </>
        ) : data.records.length ? (
          <>
            <Table
              caption="Compliance deadlines"
              headings={[
                "Deadline / period",
                "Client",
                "Type",
                "Date",
                "Status",
              ]}
            >
              {data.records.map((event) => (
                <tr key={event.id + event.source}>
                  <td>
                    <Link
                      className="op-record-title"
                      href={href(event.id, event.source)}
                    >
                      {event.title}
                    </Link>
                    <span className="op-cell-secondary">{event.period}</span>
                  </td>
                  <td>{event.clientName}</td>
                  <td>{event.source}</td>
                  <td>{formatOperationDate(event.date)}</td>
                  <td>
                    <Badge value={event.status} />
                  </td>
                </tr>
              ))}
            </Table>
            <Pagination
              base={base}
              search={{ month: data.month, view: "list" }}
              data={data}
            />
          </>
        ) : (
          <EmptyRecords
            title="No deadlines this month."
            description="Add filing deadlines or set dates on your work items."
          />
        )}
      </section>
    </>
  );
}
export async function ComplianceDetail({
  firmId,
  id,
}: {
  firmId: string;
  id: string;
}) {
  const data = await operationPage(
      deadlineDetails(await headers(), firmId, id),
    ),
    r = data.record;
  return (
    <>
      <DetailHeader
        back={`/firm/${firmId}/compliance`}
        backLabel="Compliance Calendar"
        eyebrow="FILING DEADLINE"
        title={r.title}
        subtitle={
          <>
            <span>
              {data.clientName} / {r.period}
            </span>
            <Badge value={r.status} />
          </>
        }
        actions={
          data.canManage && (
            <DeadlineForm
              key={`${id}:${r.version}`}
              firmId={firmId}
              clientId={r.clientId}
              record={r}
            />
          )
        }
      />
      <ArchivedNotice archived={!!data.archivedAt} />
      <section className="ws-panel op-card">
        <Details>
          <Detail label="Due date">{formatOperationDate(r.dueDate)}</Detail>
          <Detail label="Internal target">
            {formatOperationDate(r.targetDate)}
          </Detail>
          <Detail label="Filed on">{formatOperationDate(r.filedOn)}</Detail>
          <Detail label="Acknowledgement">
            {r.reference ?? "Not recorded"}
          </Detail>
        </Details>
        <p className="op-prose">{r.notes}</p>
        {r.workId && (
          <Link
            className="op-text-link"
            href={`/firm/${firmId}/work/${r.workId}`}
          >
            Open related work and deliverables
          </Link>
        )}
      </section>
      <div className="op-section-heading">
        <h2>Filing history</h2>
      </div>
      <History records={await operationHistory(firmId, "deadline", id)} />
    </>
  );
}
