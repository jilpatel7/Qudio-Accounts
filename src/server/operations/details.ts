import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from "drizzle-orm";
import { getDatabase } from "../db";
import { member, user } from "../db/schema";
import { clientAssignment } from "../db/client-schema";
import { documentVersion, documentUpload } from "../db/document-schema";
import { portalPublication } from "../db/portal-schema";
import { operationEvent } from "../db/operations-schema";
import { requireDocument, isManager } from "./access";
import { requireFirm } from "../firms";
import { AccessError } from "../access";
import {
  pageWindow,
  scalar,
  searchPattern,
  type OperationSearch,
} from "./reads";
export async function fileHistory(
  headers: Headers,
  firmId: string,
  id: string,
  search: OperationSearch,
) {
  const context = await requireDocument(headers, firmId, id),
    db = getDatabase();
  const condition = and(
    eq(documentVersion.firmId, firmId),
    eq(documentVersion.documentId, id),
  );
  const [total] = await db
      .select({ count: count() })
      .from(documentVersion)
      .where(condition),
    paging = pageWindow(total.count, search.page);
  const records = await db
    .select({
      id: documentVersion.id,
      ordinal: documentVersion.ordinal,
      reviewStatus: documentVersion.reviewStatus,
      reviewReason: documentVersion.reviewReason,
      version: documentVersion.version,
      reviewedAt: documentVersion.reviewedAt,
      reviewer: user.name,
      originalName: documentUpload.originalName,
      portalSource: documentUpload.portalSource,
      uploadedBy: sql<string>`(select name from "user" where id=${documentUpload.uploadedBy})`,
      publication: portalPublication,
      size: documentUpload.size,
      createdAt: documentVersion.createdAt,
    })
    .from(documentVersion)
    .innerJoin(documentUpload, eq(documentUpload.id, documentVersion.uploadId))
    .leftJoin(user, eq(user.id, documentVersion.reviewedBy))
    .leftJoin(
      portalPublication,
      eq(portalPublication.versionId, documentVersion.id),
    )
    .where(condition)
    .orderBy(desc(documentVersion.ordinal))
    .limit(20)
    .offset(paging.offset);
  return { context, records, total: total.count, ...paging };
}
export async function operationHistory(
  firmId: string,
  type: string,
  id: string,
) {
  // Internal helper: caller must authorize the owning entity first.
  return getDatabase()
    .select({
      id: operationEvent.id,
      action: operationEvent.action,
      actor: user.name,
      createdAt: operationEvent.createdAt,
    })
    .from(operationEvent)
    .leftJoin(user, eq(user.id, operationEvent.actorId))
    .where(
      and(
        eq(operationEvent.firmId, firmId),
        eq(operationEvent.entityType, type),
        eq(operationEvent.entityId, id),
      ),
    )
    .orderBy(desc(operationEvent.createdAt))
    .limit(20);
}
export async function peopleOptions(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId);
  if (!isManager(context))
    throw new AccessError(
      403,
      "MANAGER_REQUIRED",
      "Only managers can assign work.",
    );
  const clientId = scalar(search.clientId),
    q = scalar(search.q).trim().slice(0, 100),
    db = getDatabase();
  const condition = and(
    eq(member.organizationId, firmId),
    or(
      sql`${member.role} in ('owner','admin')`,
      and(
        eq(member.role, "member"),
        sql`exists(select 1 from ${clientAssignment} where ${clientAssignment.firmId} = ${firmId} and ${clientAssignment.clientId} = ${clientId} and ${clientAssignment.userId} = ${member.userId})`,
      ),
    ),
    q ? ilike(user.name, searchPattern(q)) : undefined,
  );
  const [total] = await db
      .select({ count: count() })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(condition),
    paging = pageWindow(total.count, search.page);
  const records = await db
    .select({ id: user.id, label: user.name, detail: member.role })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(condition)
    .orderBy(asc(user.name), asc(user.id))
    .limit(20)
    .offset(paging.offset);
  return { records, total: total.count, ...paging };
}

export async function workPeople(ids: (string | null)[]) {
  const selected = ids.filter((id): id is string => !!id);
  return selected.length
    ? getDatabase()
        .select({ id: user.id, label: user.name })
        .from(user)
        .where(inArray(user.id, selected))
    : [];
}
