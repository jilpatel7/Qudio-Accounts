import "server-only";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { notification, mailJob } from "../db/queue-schema";
import { requireFirm } from "../firms";
import {
  requireManager,
  lockFirmManager,
  managementLog,
} from "../management/access";
import { workScope } from "../operations/access";
import { clientScope, type FirmContext } from "../clients/access";
import { pageWindow, type OperationSearch } from "../operations/reads";

import { AccessError } from "../access";
export function notificationScope(context: FirmContext) {
  const id = notification.entityId;
  return and(
    eq(notification.firmId, context.workspace.id),
    eq(notification.userId, context.account.user.id),
    sql`(${notification.entityKind} is null or (${notification.entityKind}='work' and exists(select 1 from work_item join client on client.id=work_item.client_id where work_item.id=${id} and ${workScope(context)})) or (${notification.entityKind}='request' and exists(select 1 from document_request join work_item on work_item.id=document_request.work_id join client on client.id=work_item.client_id where document_request.id=${id} and ${workScope(context)})) or (${notification.entityKind}='deadline' and exists(select 1 from compliance_deadline join client on client.id=compliance_deadline.client_id left join work_item on work_item.id=compliance_deadline.work_id where compliance_deadline.id=${id} and ${clientScope(context)} and (compliance_deadline.work_id is null or ${workScope(context)}))) or (${notification.entityKind}='invoice' and ${["owner", "admin"].includes(context.workspace.role)} and exists(select 1 from invoice where invoice.id=${id} and invoice.firm_id=${context.workspace.id})))`,
  );
}
export async function notifications(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId),
    db = getDatabase(),
    scope = notificationScope(context),
    [total] = await db
      .select({ count: count() })
      .from(notification)
      .where(scope),
    paging = pageWindow(total.count, search.page),
    records = await db
      .select({
        id: notification.id,
        title: notification.title,
        message: notification.message,
        href: notification.href,
        readAt: notification.readAt,
        createdAt: notification.createdAt,
      })
      .from(notification)
      .where(scope)
      .orderBy(desc(notification.createdAt), notification.id)
      .limit(20)
      .offset(paging.offset);
  return { records, total: total.count, ...paging };
}
export async function markNotification(
  headers: Headers,
  firmId: string,
  id: string,
) {
  const context = await requireFirm(headers, firmId);
  const [saved] = await getDatabase()
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.id, id), notificationScope(context)))
    .returning({ id: notification.id });
  if (!saved)
    throw new AccessError(
      404,
      "NOTIFICATION_UNAVAILABLE",
      "This notification is unavailable.",
    );
  return saved;
}
export async function deliveries(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  await requireManager(headers, firmId);
  const db = getDatabase(),
    scope = eq(mailJob.firmId, firmId),
    [total] = await db.select({ count: count() }).from(mailJob).where(scope),
    paging = pageWindow(total.count, search.page),
    records = await db
      .select({
        id: mailJob.id,
        kind: mailJob.kind,
        state: mailJob.state,
        attempts: mailJob.attempts,
        sentAt: mailJob.sentAt,
        lastError: mailJob.lastError,
        createdAt: mailJob.createdAt,
      })
      .from(mailJob)
      .where(scope)
      .orderBy(desc(mailJob.createdAt), mailJob.id)
      .limit(20)
      .offset(paging.offset);
  return { records, total: total.count, ...paging };
}
export async function retryDelivery(
  headers: Headers,
  firmId: string,
  id: string,
) {
  const context = await requireManager(headers, firmId);
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context),
      [job] = await tx
        .select()
        .from(mailJob)
        .where(and(eq(mailJob.firmId, firmId), eq(mailJob.id, id)))
        .for("update");
    if (!job || job.state !== "failed")
      throw new AccessError(
        409,
        "NOT_RETRYABLE",
        "Only failed deliveries can be retried. Resend an invitation to renew its link.",
      );
    await tx
      .update(mailJob)
      .set({
        state: "pending",
        attempts: 0,
        availableAt: new Date(),
        lastError: null,
      })
      .where(eq(mailJob.id, id));
    await managementLog(tx, current, "notification.delivery_retried");
    return { id };
  });
}
