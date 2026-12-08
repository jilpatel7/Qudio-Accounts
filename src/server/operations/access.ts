import "server-only";
import { and, eq, or } from "drizzle-orm";
import { getDatabase } from "../db";
import { engagement, workItem } from "../db/operations-schema";
import { client } from "../db/client-schema";
import { document, documentRequest } from "../db/document-schema";
import { requireFirm } from "../firms";
import {
  clientScope,
  managesClients,
  type FirmContext,
} from "../clients/access";
import { AccessError } from "../access";
export const isManager = (context: FirmContext) =>
  managesClients(context.workspace.role);
export const workScope = (context: FirmContext) =>
  and(
    clientScope(context),
    eq(workItem.firmId, context.workspace.id),
    isManager(context)
      ? undefined
      : or(
          eq(workItem.assigneeId, context.account.user.id),
          eq(workItem.reviewerId, context.account.user.id),
        ),
  );
export const canPrepare = (
  context: FirmContext,
  work: typeof workItem.$inferSelect,
) => isManager(context) || work.assigneeId === context.account.user.id;
export const canReview = (
  context: FirmContext,
  work: typeof workItem.$inferSelect,
) => isManager(context) || work.reviewerId === context.account.user.id;
export async function requireEngagement(
  headers: Headers,
  firmId: string,
  id: string,
) {
  const context = await requireFirm(headers, firmId);
  const [row] = await getDatabase()
    .select({
      record: engagement,
      clientName: client.name,
      clientArchivedAt: client.archivedAt,
    })
    .from(engagement)
    .innerJoin(
      client,
      and(
        eq(client.id, engagement.clientId),
        eq(client.firmId, engagement.firmId),
      ),
    )
    .where(
      and(
        eq(engagement.firmId, firmId),
        eq(engagement.id, id),
        clientScope(context),
      ),
    )
    .limit(1);
  if (!row)
    throw new AccessError(
      404,
      "ENGAGEMENT_NOT_FOUND",
      "This engagement is unavailable.",
    );
  return { ...context, ...row, canManage: isManager(context) };
}
export async function requireWork(
  headers: Headers,
  firmId: string,
  id: string,
) {
  const context = await requireFirm(headers, firmId);
  const [row] = await getDatabase()
    .select({
      record: workItem,
      clientName: client.name,
      clientArchivedAt: client.archivedAt,
      engagementName: engagement.name,
      engagementStatus: engagement.status,
    })
    .from(workItem)
    .innerJoin(
      client,
      and(eq(client.id, workItem.clientId), eq(client.firmId, workItem.firmId)),
    )
    .innerJoin(engagement, eq(engagement.id, workItem.engagementId))
    .where(and(eq(workItem.id, id), workScope(context)))
    .limit(1);
  if (!row)
    throw new AccessError(
      404,
      "WORK_NOT_FOUND",
      "This work item is unavailable.",
    );
  return {
    ...context,
    ...row,
    canManage: isManager(context),
    canPrepare: canPrepare(context, row.record),
    canReview: canReview(context, row.record),
  };
}
export async function requireDocumentRequest(
  headers: Headers,
  firmId: string,
  id: string,
) {
  await requireFirm(headers, firmId);
  const [record] = await getDatabase()
    .select()
    .from(documentRequest)
    .where(and(eq(documentRequest.firmId, firmId), eq(documentRequest.id, id)))
    .limit(1);
  if (!record)
    throw new AccessError(
      404,
      "REQUEST_NOT_FOUND",
      "This document request is unavailable.",
    );
  const context = await requireWork(headers, firmId, record.workId);
  return { ...context, request: record };
}
export async function requireDocument(
  headers: Headers,
  firmId: string,
  id: string,
) {
  await requireFirm(headers, firmId);
  const [record] = await getDatabase()
    .select()
    .from(document)
    .where(and(eq(document.firmId, firmId), eq(document.id, id)))
    .limit(1);
  if (!record)
    throw new AccessError(
      404,
      "DOCUMENT_NOT_FOUND",
      "This document is unavailable.",
    );
  const context = await requireWork(headers, firmId, record.workId);
  return { ...context, document: record };
}
