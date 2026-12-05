import Link from "next/link";
import { Building2, Mail, MapPin, ShieldCheck, UsersRound } from "lucide-react";
import { clientPageContext } from "@/server/clients/pages";
export default async function ClientOverviewPage({
  params,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
}) {
  const { firmId, clientId } = await params,
    data = await clientPageContext(firmId, clientId),
    record = data.client;
  const primary = data.contacts.find((contact) => contact.isPrimary),
    base = `/firm/${firmId}/clients/${clientId}`;
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: data.workspace.timeZone,
  });
  return (
    <div className="cl-overview-grid">
      <div className="cl-overview-main">
        <section className="ws-panel">
          <div className="ws-panel-heading">
            <div>
              <h2>Client details</h2>
              <p>The essentials for this relationship.</p>
            </div>
            <Building2 size={19} />
          </div>
          <dl className="cl-details-grid">
            <div>
              <dt>Client name</dt>
              <dd>{record.name}</dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{record.kind === "business" ? "Business" : "Individual"}</dd>
            </div>
            <div>
              <dt>PAN</dt>
              <dd>{record.pan || "Not added"}</dd>
            </div>
            <div>
              <dt>GSTIN</dt>
              <dd>{record.gstin || "Not added"}</dd>
            </div>
            <div>
              <dt>General email</dt>
              <dd>
                {record.email ? (
                  <a href={`mailto:${encodeURIComponent(record.email)}`}>
                    {record.email}
                  </a>
                ) : (
                  "Not added"
                )}
              </dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{record.phone || "Not added"}</dd>
            </div>
            <div className="cl-wide">
              <dt>
                <MapPin size={13} /> Address
              </dt>
              <dd className="cl-address">{record.address || "Not added"}</dd>
            </div>
          </dl>
        </section>
        <div className="cl-inline-hint">
          <ShieldCheck size={18} />
          <p>
            PAN and GSTIN are stored as supplied. A format check does not verify
            registration or current status.
          </p>
        </div>
      </div>
      <aside className="cl-overview-aside">
        <section className="ws-panel">
          <div className="ws-panel-heading">
            <div>
              <h2>Primary contact</h2>
              <p>Your first point of contact.</p>
            </div>
            <UsersRound size={18} />
          </div>
          <div className="cl-primary-contact">
            {primary ? (
              <>
                <strong>{primary.name}</strong>
                {primary.designation && <span>{primary.designation}</span>}
                <a href={`mailto:${encodeURIComponent(primary.email)}`}>
                  <Mail size={14} />
                  {primary.email}
                </a>
                {primary.phone && <span>{primary.phone}</span>}
              </>
            ) : (
              <>
                <strong>No primary contact yet</strong>
                <p>
                  {data.canManage
                    ? "Add the person you usually work with at this client."
                    : "An owner or admin can add client contacts."}
                </p>
              </>
            )}
            <Link
              className="ws-button ws-button-white"
              href={`${base}/contacts`}
            >
              {data.canManage ? "Manage contacts" : "View contacts"}
              <span className="ws-count-label">{data.contacts.length}</span>
            </Link>
          </div>
        </section>
        <section className="ws-panel cl-record-card">
          <h2>Client record</h2>
          <dl>
            <div>
              <dt>Created</dt>
              <dd>{date.format(record.createdAt)}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{date.format(record.updatedAt)}</dd>
            </div>
            <div>
              <dt>Access</dt>
              <dd>
                {data.canManage ? "Owner / admin" : "Assigned, read-only"}
              </dd>
            </div>
          </dl>
          <Link href={`${base}/activity`}>View activity history</Link>
        </section>
      </aside>
    </div>
  );
}
