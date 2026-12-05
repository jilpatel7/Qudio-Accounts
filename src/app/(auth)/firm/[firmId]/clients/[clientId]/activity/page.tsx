import Link from "next/link";
import { Check, Clock3 } from "lucide-react";
import { clientPageContext, clientHistory } from "@/server/clients/pages";
import { clientEventLabels } from "@/lib/client-sections";
export default async function ClientActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { firmId, clientId } = await params,
    search = await searchParams;
  const context = await clientPageContext(firmId, clientId),
    data = await clientHistory(
      firmId,
      clientId,
      typeof search.page === "string" ? search.page : undefined,
    );
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: context.workspace.timeZone,
  });
  return (
    <section className="ws-panel">
      <div className="ws-panel-heading">
        <div>
          <h2>Client activity</h2>
          <p>A history of profile, contact and staff-access changes.</p>
        </div>
        <Clock3 size={19} />
      </div>
      <ol className="ws-activity-list cl-history">
        {data.events.map((event) => (
          <li key={event.id}>
            <span className="ws-activity-marker">
              <Check size={14} />
            </span>
            <div>
              <strong>
                {clientEventLabels[event.action] || "Client record changed"}
              </strong>
              <time dateTime={event.createdAt.toISOString()}>
                {date.format(event.createdAt)}
              </time>
            </div>
          </li>
        ))}
      </ol>
      <div className="ws-table-footer">
        <span>{data.total} events</span>
        <div>
          {data.page > 1 && (
            <Link href={`?page=${data.page - 1}`}>Previous</Link>
          )}
          <span>
            Page {data.page} of {data.pages}
          </span>
          {data.page < data.pages && (
            <Link href={`?page=${data.page + 1}`}>Next</Link>
          )}
        </div>
      </div>
    </section>
  );
}
