import Link from "next/link";
import { portalInvoice } from "@/server/portal/reads";
import type { PortalContext } from "@/server/portal/access";
import { money, type InvoiceLine } from "@/lib/billing";
import { formatOperationDate } from "@/lib/operations";
import { portalBase } from "@/lib/portal";
import type { OperationSearch } from "@/server/operations/reads";
import { PortalPrint } from "./client-actions";
import { PortalPagination } from "./views";
type Party = {
  name: string;
  address?: string;
  email?: string;
  phone?: string;
  gstin?: string;
  pan?: string;
};
export async function PortalInvoiceView({
  context,
  id,
  search,
}: {
  context: PortalContext;
  id: string;
  search: OperationSearch;
}) {
  const data = await portalInvoice(
      context,
      id,
      typeof search.page === "string" ? search.page : undefined,
    ),
    r = data.record,
    seller = r.seller as Party,
    buyer = r.buyer as Party,
    lines = r.lines as InvoiceLine[],
    base = portalBase(context.firmId, context.clientId);
  return (
    <>
      <div className="pt-invoice-tools pt-no-print">
        <Link href={`${base}/billing`}>← All invoices</Link>
        <PortalPrint />
      </div>
      <article className="pt-invoice">
        <div className="pt-file-top">
          <div>
            <span className="pt-eyebrow">
              {r.state === "void" ? "VOID INVOICE" : "PROFESSIONAL FEE INVOICE"}
            </span>
            <h1>{r.number}</h1>
          </div>
          <div>
            <p>Issued {formatOperationDate(r.issuedOn)}</p>
            <p>Due {formatOperationDate(r.dueDate)}</p>
          </div>
        </div>
        <div className="pt-parties">
          {[
            ["From", seller],
            ["Bill to", buyer],
          ].map(([label, value]) => {
            const party = value as Party;
            return (
              <section key={String(label)}>
                <span className="pt-eyebrow">{String(label)}</span>
                <h2>{party?.name}</h2>
                <p className="pt-prose">{party?.address}</p>
                <p>
                  {party?.email} {party?.phone}
                </p>
                {party?.gstin && <p>GSTIN: {party.gstin}</p>}
                {party?.pan && <p>PAN: {party.pan}</p>}
              </section>
            );
          })}
        </div>
        {r.placeOfSupply && <p>Place of supply: {r.placeOfSupply}</p>}
        <div className="pt-table-scroll">
          <table>
            <caption>Professional-fee invoice items</caption>
            <thead>
              <tr>
                {[
                  "Description / SAC",
                  "Quantity",
                  "Rate",
                  "Discount",
                  "Tax rate",
                  "Total",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => (
                <tr key={i}>
                  <td>
                    {line.description}
                    {line.sac && <small>SAC {line.sac}</small>}
                  </td>
                  <td>{line.quantity}</td>
                  <td>{money(line.ratePaise)}</td>
                  <td>{money(line.discount)}</td>
                  <td>{line.taxRate}%</td>
                  <td>{money(line.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="pt-totals">
          {[
            ["Subtotal", r.subtotal],
            ["Discount", -r.discount],
            ["CGST", r.cgst],
            ["SGST", r.sgst],
            ["IGST", r.igst],
            ["Total", r.total],
            ...(r.state === "issued"
              ? [
                  ["Received", r.paid],
                  ["Outstanding", r.total - r.paid],
                ]
              : []),
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{money(Number(value))}</dd>
            </div>
          ))}
        </dl>
        {r.state === "void" && (
          <p className="pt-feedback">
            This invoice has been voided. No payment is due against this
            invoice.
          </p>
        )}
        {r.paymentInstructions && (
          <section>
            <h3>Payment instructions</h3>
            <p className="pt-prose">{r.paymentInstructions}</p>
          </section>
        )}
      </article>
      <section className="pt-card pt-no-print">
        <h2>Payments recorded by your firm</h2>
        {data.payments.length ? (
          <div className="pt-table-scroll">
            <table>
              <caption>Invoice receipts and reversals</caption>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{formatOperationDate(payment.paidOn)}</td>
                    <td>{payment.method}</td>
                    <td>{money(payment.amount)}</td>
                    <td>{payment.reversedAt ? "Reversed" : "Received"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No payments recorded yet.</p>
        )}
        <PortalPagination
          base={`${base}/billing/${id}`}
          search={search}
          data={data}
        />
      </section>
    </>
  );
}
