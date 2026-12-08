import "server-only";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { getDatabase } from "./db";
import { workItem } from "./db/operations-schema";
import { invoice } from "./db/billing-schema";
import { client } from "./db/client-schema";
import { user } from "./db/schema";
import { requireFirm } from "./firms";
import { requireClient } from "./clients/access";
import { workScope } from "./operations/access";
import { paidFor } from "./billing/reads";
import { AccessError } from "./access";
import { operationDate, todayInZone } from "@/lib/operations";
import { addDays } from "@/lib/recurrence";
import { scalar, pageWindow, type OperationSearch } from "./operations/reads";
export async function workReport(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
  exporting = false,
) {
  const context = await requireFirm(headers, firmId),
    today = todayInZone(context.workspace.timeZone),
    from =
      operationDate(scalar(search.from), "From date") ?? addDays(today, -30),
    to = operationDate(scalar(search.to), "To date") ?? addDays(today, 30),
    clientId = scalar(search.clientId);
  if (
    to < from ||
    new Date(to).getTime() - new Date(from).getTime() > 366 * 86400000
  )
    throw new AccessError(
      400,
      "INVALID_RANGE",
      "Choose a date range up to 366 days.",
    );
  if (clientId) await requireClient(headers, firmId, clientId);
  const date = sql`coalesce(${workItem.targetDate},${workItem.statutoryDate})`,
    scope = and(
      workScope(context),
      isNull(client.archivedAt),
      clientId ? eq(workItem.clientId, clientId) : undefined,
      sql`(${date} is null or ${date} between ${from} and ${to})`,
    ),
    db = getDatabase(),
    [summary] = await db
      .select({
        total: count(),
        open: sql<number>`count(*) filter(where ${workItem.status} not in ('completed','cancelled'))::int`,
        overdue: sql<number>`count(*) filter(where ${date}<${today} and ${workItem.status} not in ('completed','cancelled'))::int`,
        review: sql<number>`count(*) filter(where ${workItem.status}='in_review')::int`,
        blocked: sql<number>`count(*) filter(where ${workItem.status}='blocked')::int`,
        unassigned: sql<number>`count(*) filter(where ${workItem.assigneeId} is null and ${workItem.status} not in ('completed','cancelled'))::int`,
      })
      .from(workItem)
      .innerJoin(client, eq(client.id, workItem.clientId))
      .where(scope),
    paging = pageWindow(summary.total, search.page);
  if (exporting && summary.total > 5000)
    throw new AccessError(
      400,
      "EXPORT_TOO_LARGE",
      "Narrow the date/client filters to export at most 5,000 work items.",
    );
  const records = await db
    .select({
      id: workItem.id,
      title: workItem.title,
      clientName: client.name,
      period: workItem.period,
      status: workItem.status,
      priority: workItem.priority,
      targetDate: workItem.targetDate,
      statutoryDate: workItem.statutoryDate,
      assignee: user.name,
    })
    .from(workItem)
    .innerJoin(client, eq(client.id, workItem.clientId))
    .leftJoin(user, eq(user.id, workItem.assigneeId))
    .where(scope)
    .orderBy(sql`${workItem.targetDate} asc nulls last`, workItem.id)
    .limit(exporting ? 5000 : 20)
    .offset(exporting ? 0 : paging.offset);
  return {
    records,
    summary,
    total: summary.total,
    ...paging,
    from,
    to,
    today,
    canManage: ["owner", "admin"].includes(context.workspace.role),
  };
}
export async function collectionReport(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
  exporting = false,
) {
  const context = await requireFirm(headers, firmId);
  if (!["owner", "admin"].includes(context.workspace.role))
    throw new AccessError(
      403,
      "MANAGER_REQUIRED",
      "Collections reports are available to owners and admins.",
    );
  const today = todayInZone(context.workspace.timeZone),
    clientId = scalar(search.clientId);
  if (clientId) await requireClient(headers, firmId, clientId);
  const balance = sql`${invoice.total}-${paidFor}`,
    age = sql`${today}::date-${invoice.dueDate}`,
    scope = and(
      eq(invoice.firmId, firmId),
      eq(invoice.state, "issued"),
      sql`${balance}>0`,
      clientId ? eq(invoice.clientId, clientId) : undefined,
    ),
    db = getDatabase(),
    [summary] = await db
      .select({
        total: count(),
        outstanding: sql<number>`coalesce(sum(${balance}),0)::bigint::float8`,
        current: sql<number>`coalesce(sum(${balance}) filter(where ${age}<=0),0)::bigint::float8`,
        days30: sql<number>`coalesce(sum(${balance}) filter(where ${age} between 1 and 30),0)::bigint::float8`,
        days60: sql<number>`coalesce(sum(${balance}) filter(where ${age} between 31 and 60),0)::bigint::float8`,
        older: sql<number>`coalesce(sum(${balance}) filter(where ${age}>60),0)::bigint::float8`,
      })
      .from(invoice)
      .where(scope),
    paging = pageWindow(summary.total, search.page);
  if (exporting && summary.total > 5000)
    throw new AccessError(
      400,
      "EXPORT_TOO_LARGE",
      "Filter to a client to export at most 5,000 invoices.",
    );
  const records = await db
    .select({
      id: invoice.id,
      number: invoice.number,
      clientName: client.name,
      dueDate: invoice.dueDate,
      total: invoice.total,
      paid: paidFor,
      balance: sql<number>`${balance}::bigint::float8`,
    })
    .from(invoice)
    .innerJoin(client, eq(client.id, invoice.clientId))
    .where(scope)
    .orderBy(invoice.dueDate, invoice.id)
    .limit(exporting ? 5000 : 20)
    .offset(exporting ? 0 : paging.offset);
  return {
    records,
    summary,
    total: summary.total,
    ...paging,
    today,
    canManage: true,
  };
}
