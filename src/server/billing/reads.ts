import "server-only";
import { and, count, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { invoice, invoicePayment } from "../db/billing-schema";
import { client } from "../db/client-schema";
import { requireClient } from "../clients/access";
import { requireManager } from "../management/access";
import { requireInvoice } from "./access";
import {
  pageWindow,
  scalar,
  searchPattern,
  type OperationSearch,
} from "../operations/reads";
import { todayInZone } from "@/lib/operations";
export const paidFor = sql<number>`coalesce((select sum(p.amount) from invoice_payment p where p.firm_id=${invoice.firmId} and p.invoice_id=${invoice.id} and p.reversed_at is null),0)::bigint::float8`;
export async function billingDirectory(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireManager(headers, firmId),
    clientId = scalar(search.clientId),
    q = scalar(search.q).trim().slice(0, 100),
    status = scalar(search.status),
    today = todayInZone(context.workspace.timeZone),
    balance = sql`${invoice.total}-${paidFor}`,
    scope = and(
      eq(invoice.firmId, firmId),
      clientId ? eq(invoice.clientId, clientId) : undefined,
    ),
    where = and(
      scope,
      ["draft", "void"].includes(status)
        ? eq(invoice.state, status)
        : ["paid", "outstanding", "overdue"].includes(status)
          ? and(
              eq(invoice.state, "issued"),
              status === "paid" ? sql`${balance}=0` : sql`${balance}>0`,
              status === "overdue"
                ? sql`${invoice.dueDate}<${today}`
                : undefined,
            )
          : undefined,
      q
        ? or(
            ilike(client.name, searchPattern(q)),
            ilike(invoice.number, searchPattern(q)),
          )
        : undefined,
    ),
    db = getDatabase();
  const [total] = await db
      .select({ count: count() })
      .from(invoice)
      .innerJoin(client, eq(client.id, invoice.clientId))
      .where(where),
    paging = pageWindow(total.count, search.page),
    records = await db
      .select({
        id: invoice.id,
        clientId: invoice.clientId,
        clientName: client.name,
        number: invoice.number,
        state: invoice.state,
        issuedOn: invoice.issuedOn,
        dueDate: invoice.dueDate,
        total: invoice.total,
        paid: paidFor,
      })
      .from(invoice)
      .innerJoin(client, eq(client.id, invoice.clientId))
      .where(where)
      .orderBy(desc(invoice.createdAt), invoice.id)
      .limit(20)
      .offset(paging.offset);
  const [summary] = await db
    .select({
      issued: sql<number>`coalesce(sum(${invoice.total}) filter(where ${invoice.state}='issued'),0)::bigint::float8`,
      outstanding: sql<number>`coalesce(sum(case when ${invoice.state}='issued' then ${invoice.total}-${paidFor} else 0 end),0)::bigint::float8`,
      overdue: sql<number>`coalesce(sum(case when ${invoice.state}='issued' and ${invoice.dueDate}<${today} then ${invoice.total}-${paidFor} else 0 end),0)::bigint::float8`,
    })
    .from(invoice)
    .where(scope);
  const fixedClient = clientId
    ? await requireClient(headers, firmId, clientId)
    : null;
  return {
    canCreate: !fixedClient?.client.archivedAt,
    records,
    total: total.count,
    ...paging,
    summary,
    today,
    q,
    status,
    clientId,
  };
}
export async function invoiceDetails(
  headers: Headers,
  firmId: string,
  id: string,
  page?: string,
) {
  const context = await requireInvoice(headers, firmId, id),
    db = getDatabase(),
    condition = and(
      eq(invoicePayment.firmId, firmId),
      eq(invoicePayment.invoiceId, id),
    ),
    [total] = await db
      .select({ count: count() })
      .from(invoicePayment)
      .where(condition),
    paging = pageWindow(total.count, page),
    payments = await db
      .select({
        id: invoicePayment.id,
        amount: invoicePayment.amount,
        paidOn: invoicePayment.paidOn,
        method: invoicePayment.method,
        reference: invoicePayment.reference,
        notes: invoicePayment.notes,
        reversedAt: invoicePayment.reversedAt,
        reversalReason: invoicePayment.reversalReason,
        version: invoicePayment.version,
      })
      .from(invoicePayment)
      .where(condition)
      .orderBy(desc(invoicePayment.createdAt), invoicePayment.id)
      .limit(20)
      .offset(paging.offset),
    [totals] = await db
      .select({
        paid: sql<number>`coalesce(sum(${invoicePayment.amount}),0)::bigint::float8`,
      })
      .from(invoicePayment)
      .where(and(condition, isNull(invoicePayment.reversedAt)));
  return {
    ...context,
    payments,
    paid: totals.paid,
    balance: context.record.total - totals.paid,
    total: total.count,
    ...paging,
  };
}
