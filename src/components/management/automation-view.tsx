import { requireManager } from "@/server/management/access";
import Link from "next/link";
import { headers } from "next/headers";
import { listRules } from "@/server/automation/rules";
import { deliveries, notifications } from "@/server/automation/notifications";
import { operationPage } from "@/server/operations/pages";
import {
  ListHeading,
  Table,
  Pagination,
  EmptyRecords,
} from "@/components/operations/list-shell";
import { Badge } from "@/components/ui/controls";
import { formatOperationDate } from "@/lib/operations";
import type { OperationSearch } from "@/server/operations/reads";
import { RuleForm } from "./rule-form";
import { ManagementAction } from "./actions";
export async function AutomationView({
  firmId,
  search,
}: {
  firmId: string;
  search: OperationSearch;
}) {
  const manager = await operationPage(requireManager(await headers(), firmId));
  const base = `/firm/${firmId}/automations`,
    delivery = search.view === "deliveries";
  return (
    <>
      <ListHeading
        eyebrow="AUTOMATIONS"
        title="A little less repeat work."
        description="Recurring work, durable reminders and delivery history. The separate worker processes due jobs."
        action={
          !delivery && (
            <RuleForm
              firmId={firmId}
              defaultAssignee={{
                id: manager.account.user.id,
                label: manager.account.user.name,
              }}
            />
          )
        }
      />
      <p className="op-notice">
        Email reminders are controlled in Settings and start disabled. Recurring
        rules run when the worker is running; queued mail is not the same as
        delivered mail.
      </p>
      <section className="ws-panel">
        <div className="cl-directory-tabs">
          <Link href={base} aria-current={!delivery ? "page" : undefined}>
            Recurring work
          </Link>
          <Link
            href={`${base}?view=deliveries`}
            aria-current={delivery ? "page" : undefined}
          >
            Email delivery history
          </Link>
        </div>
        {delivery ? (
          <DeliveryList firmId={firmId} search={search} base={base} />
        ) : (
          <RuleList firmId={firmId} search={search} base={base} />
        )}
      </section>
    </>
  );
}
async function RuleList({
  firmId,
  search,
  base,
}: {
  firmId: string;
  search: OperationSearch;
  base: string;
}) {
  const data = await operationPage(listRules(await headers(), firmId, search));
  return (
    <>
      {data.records.length ? (
        <Table
          caption="Recurring work rules"
          headings={[
            "Rule / engagement",
            "Client",
            "Frequency / next date",
            "State",
            "Actions",
          ]}
        >
          {data.records.map(({ record: r, clientName, engagementName }) => (
            <tr key={r.id}>
              <td>
                <strong>{r.title}</strong>
                <span className="op-cell-secondary">{engagementName}</span>
              </td>
              <td>{clientName}</td>
              <td>
                {r.cadence}
                <span className="op-cell-secondary">
                  {formatOperationDate(r.nextDate)}
                </span>
              </td>
              <td>
                <Badge value={r.active ? "active" : "paused"} />
                {r.lastError && <p className="op-error">{r.lastError}</p>}
              </td>
              <td>
                <div className="op-action-row">
                  <RuleForm
                    key={`${r.id}:${r.version}`}
                    firmId={firmId}
                    record={r}
                    engagementName={engagementName}
                  />
                  <ManagementAction
                    endpoint={`/api/firm/${firmId}/automations/${r.id}/status`}
                    label={r.active ? "Pause" : "Resume"}
                    payload={{ version: r.version, active: !r.active }}
                  />
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyRecords
          title="No recurring rules."
          description="Add a rule for an active engagement. Each generated period becomes a real work item."
        />
      )}
      <Pagination base={base} search={{}} data={data} />
    </>
  );
}
async function DeliveryList({
  firmId,
  search,
  base,
}: {
  firmId: string;
  search: OperationSearch;
  base: string;
}) {
  const data = await operationPage(deliveries(await headers(), firmId, search));
  return (
    <>
      {data.records.length ? (
        <Table
          caption="Email deliveries"
          headings={[
            "Message type",
            "State",
            "Attempts",
            "Delivery / error",
            "Action",
          ]}
        >
          {data.records.map((r) => (
            <tr key={r.id}>
              <td>{r.kind.replaceAll("_", " ")}</td>
              <td>
                <Badge value={r.state} />
              </td>
              <td>{r.attempts}</td>
              <td>
                {r.sentAt
                  ? r.sentAt.toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })
                  : (r.lastError ?? "Awaiting worker")}
              </td>
              <td>
                {r.state === "failed" && (
                  <ManagementAction
                    label="Retry delivery"
                    endpoint={`/api/firm/${firmId}/deliveries/${r.id}/retry`}
                    payload={{}}
                  />
                )}
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyRecords
          title="No messages queued yet."
          description="Invitations and enabled reminders will appear here with their actual delivery status."
        />
      )}
      <Pagination base={base} search={{ view: "deliveries" }} data={data} />
    </>
  );
}
export async function NotificationView({
  firmId,
  search,
}: {
  firmId: string;
  search: OperationSearch;
}) {
  const data = await operationPage(
      notifications(await headers(), firmId, search),
    ),
    base = `/firm/${firmId}/notifications`;
  return (
    <>
      <ListHeading
        eyebrow="YOUR NOTIFICATIONS"
        title="What needs your attention."
        description="Reminders for the records you currently have permission to access."
      />
      <section className="ws-panel">
        {data.records.length ? (
          <div>
            {data.records.map((r) => (
              <article
                className={`op-card ${!r.readAt ? "ca-notification-unread" : ""}`}
                key={r.id}
              >
                <h2>{r.title}</h2>
                <p className="op-prose">{r.message}</p>
                <div className="op-action-row">
                  <Link className="op-text-link" href={r.href}>
                    Open record
                  </Link>
                  {!r.readAt && (
                    <ManagementAction
                      label="Mark read"
                      endpoint={`/api/firm/${firmId}/notifications/${r.id}/read`}
                      payload={{}}
                    />
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyRecords
            title="You're all caught up."
            description="Due reminders appear here when the worker processes them."
          />
        )}
        <Pagination base={base} search={{}} data={data} />
      </section>
    </>
  );
}
