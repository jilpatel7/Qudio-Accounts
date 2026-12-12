import Link from "next/link";
import { headers } from "next/headers";
import { billingDirectory, invoiceDetails } from "@/server/billing/reads";
import { operationPage } from "@/server/operations/pages";
import { operationHistory } from "@/server/operations/details";
import { Badge } from "@/components/ui/controls";
import {
  ListHeading,
  ListFilters,
  Table,
  Pagination,
  EmptyRecords,
  History,
} from "@/components/operations/list-shell";
import {
  DetailHeader,
  ArchivedNotice,
} from "@/components/operations/detail-shell";
import { money, type InvoiceLine } from "@/lib/billing";
import { formatOperationDate, todayInZone } from "@/lib/operations";
import type { OperationSearch } from "@/server/operations/reads";
import {
  InvoiceForm,
  InvoiceDecision,
  PaymentForm,
  ReversePaymentForm,
  PrintInvoice,
} from "./invoice-form";
import { PublicationPanel } from "@/components/portal/publication-panel";
type Party = {
  name: string;
  address?: string | null;
  email?: string | null;
  phone?: string | null;
  gstin?: string | null;
  pan?: string | null;
};
export async function BillingView({
  firmId,
  search,
  clientId,
}: {
  firmId: string;
  search: OperationSearch;
  clientId?: string;
}) {
  const query = { ...search, ...(clientId ? { clientId } : {}) },
    data = await operationPage(
      billingDirectory(await headers(), firmId, query),
    ),
    base = `/firm/${firmId}${clientId ? `/clients/${clientId}` : ""}/billing`;
  return (
    <>
      <ListHeading
        eyebrow="BILLING & COLLECTIONS"
        title="Your fees. A clearer picture."
        description="Draft and issue professional-fee invoices, record receipts and track outstanding balances."
        action={
          data.canCreate && (
            <InvoiceForm
              firmId={firmId}
              clientId={clientId}
              today={data.today}
            />
          )
        }
      />
      <div className="ca-billing-stats">
        {[
          ["Issued value", data.summary.issued],
          ["Outstanding", data.summary.outstanding],
          ["Overdue", data.summary.overdue],
        ].map(([label, value]) => (
          <div className="ws-panel" key={label}>
            <span>{label}</span>
            <strong>{money(Number(value))}</strong>
          </div>
        ))}
      </div>
      <section className="ws-panel">
        <ListFilters
          base={base}
          search={query}
          clientFilter={!clientId ? firmId : undefined}
          statuses={{
            draft: "Drafts",
            outstanding: "Outstanding",
            overdue: "Overdue",
            paid: "Paid",
            void: "Void",
          }}
        />
        {data.records.length ? (
          <Table
            caption="Professional-fee invoices"
            headings={[
              "Invoice",
              "Client",
              "Due",
              "Amount",
              "Outstanding",
              "Status",
            ]}
          >
            {data.records.map((r) => {
              const balance = r.total - r.paid,
                status =
                  r.state !== "issued"
                    ? r.state
                    : balance === 0
                      ? "paid"
                      : r.dueDate < data.today
                        ? "overdue"
                        : "outstanding";
              return (
                <tr key={r.id}>
                  <td>
                    <Link
                      className="op-record-title"
                      href={`/firm/${firmId}/billing/${r.id}`}
                    >
                      {r.number ?? "Draft invoice"}
                    </Link>
                    <span className="op-cell-secondary">
                      {formatOperationDate(r.issuedOn)}
                    </span>
                  </td>
                  <td>{r.clientName}</td>
                  <td>{formatOperationDate(r.dueDate)}</td>
                  <td>{money(r.total)}</td>
                  <td>{r.state === "issued" ? money(balance) : "N/A"}</td>
                  <td>
                    <Badge value={status} />
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <EmptyRecords
            title="No invoices in this view."
            description="Create a draft for a client, then issue it when the details are final."
          />
        )}
        <Pagination base={base} search={query} data={data} />
      </section>
    </>
  );
}
export async function InvoiceDetail({
  firmId,
  id,
  search,
}: {
  firmId: string;
  id: string;
  search: OperationSearch;
}) {
  const data = await operationPage(
      invoiceDetails(
        await headers(),
        firmId,
        id,
        typeof search.page === "string" ? search.page : undefined,
      ),
    ),
    r = data.record,
    today = todayInZone(data.workspace.timeZone),
    lines = r.lines as InvoiceLine[],
    seller = r.seller as Party | null,
    buyer = (r.buyer as Party | null) ?? data.client,
    readOnly = !!data.client.archivedAt;
  return (
    <>
      <div className="ca-no-print">
        <DetailHeader
          back={`/firm/${firmId}/billing`}
          backLabel="Billing & Collections"
          eyebrow="PROFESSIONAL-FEE INVOICE"
          title={r.number ?? "Draft invoice"}
          subtitle={
            <>
              <span>{data.client.name}</span>
              <Badge value={r.state} />
            </>
          }
          actions={
            <>
              {r.state === "draft" && !readOnly && (
                <InvoiceForm
                  key={`${id}:${r.version}`}
                  firmId={firmId}
                  clientId={r.clientId}
                  record={r}
                  today={today}
                />
              )}
              {r.state === "draft" && !readOnly && (
                <InvoiceDecision
                  firmId={firmId}
                  id={id}
                  version={r.version}
                  action="issue"
                />
              )}
              {r.state !== "void" && !readOnly && (
                <InvoiceDecision
                  firmId={firmId}
                  id={id}
                  version={r.version}
                  action="void"
                />
              )}
              <PrintInvoice />
            </>
          }
        />
        <ArchivedNotice archived={readOnly} />
        {!readOnly && r.number && r.state !== "draft" && (
          <PublicationPanel
            firmId={firmId}
            clientId={r.clientId}
            kind="invoice"
            resourceId={id}
            defaultTitle={r.number}
          />
        )}
      </div>
      <section className="ws-panel ca-invoice-paper">
        <div className="ca-invoice-paper-top">
          <div>
            <span className="ws-eyebrow">
              {r.state === "draft"
                ? "DRAFT / NOT ISSUED"
                : r.state === "void"
                  ? "VOID INVOICE"
                  : "PROFESSIONAL FEE INVOICE"}
            </span>
            <h2>{r.number ?? "Draft"}</h2>
          </div>
          <div>
            <p>Invoice date: {formatOperationDate(r.issuedOn)}</p>
            <p>Payment due: {formatOperationDate(r.dueDate)}</p>
          </div>
        </div>
        <div className="op-form-grid">
          <div>
            <span className="ws-eyebrow">FROM</span>
            <h3>{seller?.name ?? data.workspace.name}</h3>
            <p className="op-prose">
              {seller?.address ?? "Billing details will be saved on issue."}
            </p>
            {seller?.gstin && <p>GSTIN: {seller.gstin}</p>}
            {seller?.pan && <p>PAN: {seller.pan}</p>}
            <p>
              {seller?.email} {seller?.phone}
            </p>
          </div>
          <div>
            <span className="ws-eyebrow">BILL TO</span>
            <h3>{buyer.name}</h3>
            <p className="op-prose">{buyer.address}</p>
            {buyer.gstin && <p>GSTIN: {buyer.gstin}</p>}
            <p>{buyer.email}</p>
            {r.placeOfSupply && <p>Place of supply: {r.placeOfSupply}</p>}
          </div>
        </div>
        <Table
          caption="Invoice line items"
          headings={[
            "Description / SAC",
            "Qty",
            "Rate",
            "Discount",
            "Tax",
            "Total",
          ]}
        >
          {lines.map((line, i) => (
            <tr key={i}>
              <td>
                {line.description}
                <span className="op-cell-secondary">
                  {line.sac ? `SAC ${line.sac}` : ""}
                </span>
              </td>
              <td>{line.quantity}</td>
              <td>{money(line.ratePaise)}</td>
              <td>{money(line.discount)}</td>
              <td>{line.taxRate}%</td>
              <td>{money(line.total)}</td>
            </tr>
          ))}
        </Table>
        <dl className="ca-invoice-totals">
          {[
            ["Subtotal", r.subtotal],
            ["Discount", -r.discount],
            ...(r.taxMode === "intra"
              ? [
                  ["CGST", r.cgst],
                  ["SGST", r.sgst],
                ]
              : r.taxMode === "inter"
                ? [["IGST", r.igst]]
                : []),
            ["Total", r.total],
            ...(r.state === "issued"
              ? [
                  ["Received", data.paid],
                  ["Outstanding", data.balance],
                ]
              : []),
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{money(Number(value))}</dd>
            </div>
          ))}
        </dl>
        {r.notes && <p className="op-prose">{r.notes}</p>}
        {r.paymentInstructions && (
          <div>
            <h3>Payment instructions</h3>
            <p className="op-prose">{r.paymentInstructions}</p>
          </div>
        )}
        {r.voidReason && (
          <p className="op-notice">Void reason: {r.voidReason}</p>
        )}
      </section>
      <div className="ca-no-print">
        <div className="op-section-heading">
          <div>
            <h2>Payments</h2>
            <p>Record receipts and preserve corrections through reversals.</p>
          </div>
          {r.state === "issued" && data.balance > 0 && !readOnly && (
            <PaymentForm
              firmId={firmId}
              id={id}
              version={r.version}
              today={today}
              balance={data.balance}
            />
          )}
        </div>
        <section className="ws-panel">
          {data.payments.length ? (
            <Table
              caption="Invoice payments"
              headings={[
                "Date / method",
                "Amount",
                "Reference / note",
                "Status",
                "Action",
              ]}
            >
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td>
                    {formatOperationDate(p.paidOn)}
                    <span className="op-cell-secondary">{p.method}</span>
                  </td>
                  <td>{money(p.amount)}</td>
                  <td>
                    {p.reference ?? "N/A"}
                    <span className="op-cell-secondary">
                      {p.reversalReason ?? p.notes}
                    </span>
                  </td>
                  <td>
                    <Badge value={p.reversedAt ? "reversed" : "received"} />
                  </td>
                  <td>
                    {!p.reversedAt && !readOnly && (
                      <ReversePaymentForm
                        firmId={firmId}
                        id={id}
                        paymentId={p.id}
                        version={p.version}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyRecords
              title="No payments recorded."
              description="Add receipts after the invoice is issued."
            />
          )}
          <Pagination
            base={`/firm/${firmId}/billing/${id}`}
            search={search}
            data={data}
          />
        </section>
        <div className="op-section-heading">
          <h2>Invoice history</h2>
        </div>
        <History records={await operationHistory(firmId, "invoice", id)} />
      </div>
    </>
  );
}
