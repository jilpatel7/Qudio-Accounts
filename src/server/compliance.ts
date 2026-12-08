import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { getDatabase } from "./db";
import { deadline } from "./db/compliance-schema";
import { workItem } from "./db/operations-schema";
import { client } from "./db/client-schema";
import { requireFirm } from "./firms";
import { requireClient, clientScope } from "./clients/access";
import { requireManager } from "./management/access";
import { workScope } from "./operations/access";
import {
  lockOperationClient,
  assertVersion,
  operationLog,
} from "./operations/transactions";
import { AccessError } from "./access";
import { objectInput, inputVersion, requestKey } from "@/lib/client-validation";
import {
  operationText,
  operationDate,
  opaqueId,
  todayInZone,
} from "@/lib/operations";
import { scalar, pageWindow, type OperationSearch } from "./operations/reads";
export const filingStatuses = {
  pending: "Pending filing",
  filed: "Filed",
  acknowledged: "Acknowledged",
  not_applicable: "Not applicable",
};
function profile(input: unknown) {
  const d = objectInput(input),
    status = String(d.status ?? "pending");
  if (!Object.hasOwn(filingStatuses, status))
    throw new AccessError(
      400,
      "INVALID_STATUS",
      "Choose a valid filing status.",
    );
  const filedOn = operationDate(d.filedOn, "Filed on"),
    reference = operationText(d.reference, "Acknowledgement reference", 300),
    notes = operationText(d.notes, "Notes", 2000, false, true);
  if (["filed", "acknowledged"].includes(status) && !filedOn)
    throw new AccessError(
      400,
      "FILING_DATE_REQUIRED",
      "Enter the date of filing.",
    );
  if (status === "acknowledged" && !reference)
    throw new AccessError(
      400,
      "REFERENCE_REQUIRED",
      "Enter the acknowledgement reference.",
    );
  if (status === "not_applicable" && !notes)
    throw new AccessError(
      400,
      "REASON_REQUIRED",
      "Explain why this deadline is not applicable.",
    );
  return {
    title: operationText(d.title, "Deadline title", 150, true)!,
    period: operationText(d.period, "Period", 64, true)!,
    targetDate: operationDate(d.targetDate, "Internal target"),
    dueDate: operationDate(d.dueDate, "Due date", true)!,
    status,
    filedOn,
    reference,
    notes,
  };
}
export async function saveDeadline(
  headers: Headers,
  firmId: string,
  id: string | null,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    data = objectInput(input),
    clientId = opaqueId(data.clientId, "Client", true)!,
    workId = opaqueId(data.workId, "Work item"),
    values = profile(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(tx, context, clientId, true);
    if (workId) {
      const [work] = await tx
        .select({ id: workItem.id })
        .from(workItem)
        .where(
          and(
            eq(workItem.firmId, firmId),
            eq(workItem.clientId, clientId),
            eq(workItem.id, workId),
          ),
        );
      if (!work)
        throw new AccessError(
          400,
          "INVALID_WORK",
          "Choose work for this client.",
        );
    }
    if (id) {
      const [record] = await tx
        .select()
        .from(deadline)
        .where(
          and(
            eq(deadline.id, id),
            eq(deadline.firmId, firmId),
            eq(deadline.clientId, clientId),
          ),
        )
        .for("update");
      if (!record)
        throw new AccessError(
          404,
          "DEADLINE_NOT_FOUND",
          "This deadline is unavailable.",
        );
      assertVersion(record, inputVersion(input));
      const [saved] = await tx
        .update(deadline)
        .set({
          ...values,
          workId,
          version: record.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(deadline.id, id))
        .returning();
      await operationLog(
        tx,
        current,
        clientId,
        "deadline",
        id,
        "deadline.updated",
      );
      return saved;
    }
    const nonce = requestKey(input),
      [created] = await tx
        .insert(deadline)
        .values({
          id: randomUUID(),
          firmId,
          clientId,
          workId,
          requestId: nonce,
          ...values,
          createdBy: current.account.user.id,
        })
        .onConflictDoNothing({ target: [deadline.firmId, deadline.requestId] })
        .returning();
    if (created) {
      await operationLog(
        tx,
        current,
        clientId,
        "deadline",
        created.id,
        "deadline.created",
      );
      return created;
    }
    const [existing] = await tx
      .select()
      .from(deadline)
      .where(and(eq(deadline.firmId, firmId), eq(deadline.requestId, nonce)));
    if (
      !existing ||
      existing.clientId !== clientId ||
      existing.workId !== workId ||
      Object.entries(values).some(
        ([key, value]) => existing[key as keyof typeof existing] !== value,
      )
    )
      throw new AccessError(409, "REQUEST_USED", "Use a new creation request.");
    return existing;
  });
}
export async function deadlineDetails(
  headers: Headers,
  firmId: string,
  id: string,
) {
  const context = await requireFirm(headers, firmId),
    [record] = await getDatabase()
      .select({
        record: deadline,
        clientName: client.name,
        archivedAt: client.archivedAt,
      })
      .from(deadline)
      .innerJoin(client, eq(client.id, deadline.clientId))
      .leftJoin(workItem, eq(workItem.id, deadline.workId))
      .where(
        and(
          eq(deadline.id, id),
          eq(deadline.firmId, firmId),
          clientScope(context),
          sql`(${deadline.workId} is null or ${workScope(context)})`,
        ),
      );
  if (!record)
    throw new AccessError(
      404,
      "DEADLINE_NOT_FOUND",
      "This deadline is unavailable.",
    );
  return {
    ...context,
    ...record,
    canManage:
      ["owner", "admin"].includes(context.workspace.role) && !record.archivedAt,
  };
}
export type CalendarEvent = {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  period: string;
  date: string;
  targetDate: string | null;
  status: string;
  source: string;
  workId: string | null;
};
export async function complianceCalendar(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId),
    clientId = scalar(search.clientId);
  const fixedClient = clientId
    ? await requireClient(headers, firmId, clientId)
    : null;
  const today = todayInZone(context.workspace.timeZone),
    month = /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(scalar(search.month))
      ? scalar(search.month)
      : today.slice(0, 7),
    start = month + "-01",
    next = new Date(`${start}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const end = next.toISOString().slice(0, 10);
  const scope = and(
      clientScope(context),
      clientId ? undefined : sql`${client.archivedAt} is null`,
      clientId ? eq(client.id, clientId) : undefined,
    ),
    work = and(
      workScope(context),
      clientId ? undefined : sql`${client.archivedAt} is null`,
      clientId ? eq(client.id, clientId) : undefined,
    );
  const query: SQL = sql`select ${deadline.id} id, ${deadline.clientId} "clientId", ${client.name} "clientName", ${deadline.title} title, ${deadline.period} period, ${deadline.dueDate}::text date, ${deadline.targetDate}::text "targetDate",${deadline.status} status,'filing' source,${deadline.workId} "workId" from ${deadline} join ${client} on ${client.id}=${deadline.clientId} left join ${workItem} on ${workItem.id}=${deadline.workId} where ${scope} and (${deadline.workId} is null or ${workScope(context)}) and ${deadline.dueDate}>=${start} and ${deadline.dueDate}<${end}
 union all select ${workItem.id},${workItem.clientId},${client.name},${workItem.title},${workItem.period},${workItem.statutoryDate}::text,${workItem.targetDate}::text,${workItem.status},'statutory',${workItem.id} from ${workItem} join ${client} on ${client.id}=${workItem.clientId} where ${work} and ${workItem.statutoryDate}>=${start} and ${workItem.statutoryDate}<${end}
 union all select ${workItem.id},${workItem.clientId},${client.name},${workItem.title},${workItem.period},${workItem.targetDate}::text,${workItem.targetDate}::text,${workItem.status},'target',${workItem.id} from ${workItem} join ${client} on ${client.id}=${workItem.clientId} where ${work} and ${workItem.targetDate}>=${start} and ${workItem.targetDate}<${end}`;
  const db = getDatabase(),
    counts = await db.execute<{ count: number }>(
      sql`select count(*)::int count from (${query}) events`,
    ),
    total = counts.rows[0].count,
    paging = pageWindow(total, search.page),
    calendar = search.view !== "list",
    rows = await db.execute<CalendarEvent>(
      sql`select * from (${query}) events order by date,source,id limit ${calendar ? 500 : 20} offset ${calendar ? 0 : paging.offset}`,
    );
  return {
    records: rows.rows,
    total,
    ...paging,
    month,
    today,
    calendar,
    canManage:
      ["owner", "admin"].includes(context.workspace.role) &&
      !fixedClient?.client.archivedAt,
  };
}
