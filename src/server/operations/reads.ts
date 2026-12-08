import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNull,
  lt,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDatabase } from "../db";
import { engagement, workItem } from "../db/operations-schema";
import {
  document,
  documentRequest,
  documentUpload,
  documentVersion,
} from "../db/document-schema";
import { client } from "../db/client-schema";
import { user } from "../db/schema";
import { requireFirm } from "../firms";
import { clientScope } from "../clients/access";
import { todayInZone } from "@/lib/operations";
import { workScope } from "./access";
export type OperationSearch = Record<string, string | string[] | undefined>;
export const scalar = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";
export const searchPattern = (value: string) =>
  `%${value.replace(/[\\%_]/g, "\\$&")}%`;
export function pageWindow(total: number, value?: string | string[]) {
  const pages = Math.max(1, Math.ceil(total / 20)),
    parsed = Number(scalar(value));
  const page =
    Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, pages) : 1;
  return { page, pages, offset: (page - 1) * 20 };
}
export async function listEngagements(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId),
    q = scalar(search.q).trim().slice(0, 100),
    clientId = scalar(search.clientId);
  const status = ["active", "paused", "closed"].includes(scalar(search.status))
    ? scalar(search.status)
    : "";
  const scope = and(
    clientScope(context),
    eq(engagement.firmId, firmId),
    clientId
      ? eq(client.id, clientId)
      : search.includeArchived === "true"
        ? undefined
        : isNull(client.archivedAt),
  );
  const conditions = and(
    scope,
    status ? eq(engagement.status, status) : undefined,
    q
      ? or(
          ilike(engagement.name, searchPattern(q)),
          ilike(client.name, searchPattern(q)),
        )
      : undefined,
  );
  const db = getDatabase();
  const [total] = await db
    .select({ count: count() })
    .from(engagement)
    .innerJoin(client, eq(client.id, engagement.clientId))
    .where(conditions);
  const paging = pageWindow(total.count, search.page);
  const records = await db
    .select({
      id: engagement.id,
      clientId: engagement.clientId,
      clientName: client.name,
      name: engagement.name,
      category: engagement.category,
      cadence: engagement.cadence,
      startsOn: engagement.startsOn,
      endsOn: engagement.endsOn,
      status: engagement.status,
      version: engagement.version,
      updatedAt: engagement.updatedAt,
    })
    .from(engagement)
    .innerJoin(client, eq(client.id, engagement.clientId))
    .where(conditions)
    .orderBy(desc(engagement.createdAt), asc(engagement.id))
    .limit(20)
    .offset(paging.offset);
  return { records, total: total.count, ...paging, q, status, clientId };
}
export async function listWork(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId),
    q = scalar(search.q).trim().slice(0, 100),
    clientId = scalar(search.clientId),
    engagementId = scalar(search.engagementId);
  const status = [
    "todo",
    "in_progress",
    "blocked",
    "in_review",
    "completed",
    "cancelled",
  ].includes(scalar(search.status))
    ? scalar(search.status)
    : "";
  const priority = ["low", "normal", "high", "urgent"].includes(
    scalar(search.priority),
  )
    ? scalar(search.priority)
    : "";
  const due = scalar(search.due) === "overdue" ? "overdue" : "";
  const scope = and(
    workScope(context),
    clientId
      ? eq(client.id, clientId)
      : search.includeArchived === "true"
        ? undefined
        : isNull(client.archivedAt),
    engagementId ? eq(workItem.engagementId, engagementId) : undefined,
  );
  const conditions = and(
    scope,
    status ? eq(workItem.status, status) : undefined,
    priority ? eq(workItem.priority, priority) : undefined,
    due
      ? and(
          lt(workItem.targetDate, todayInZone(context.workspace.timeZone)),
          notInArray(workItem.status, ["completed", "cancelled"]),
        )
      : undefined,
    scalar(search.openOnly) === "true"
      ? notInArray(workItem.status, ["completed", "cancelled"])
      : undefined,
    scalar(search.mine) === "true"
      ? eq(workItem.assigneeId, context.account.user.id)
      : undefined,
    q
      ? or(
          ilike(workItem.title, searchPattern(q)),
          ilike(workItem.period, searchPattern(q)),
          ilike(client.name, searchPattern(q)),
        )
      : undefined,
  );
  const db = getDatabase(),
    assignee = alias(user, "work_assignee"),
    reviewer = alias(user, "work_reviewer");
  const [total] = await db
    .select({ count: count() })
    .from(workItem)
    .innerJoin(client, eq(client.id, workItem.clientId))
    .where(conditions);
  const paging = pageWindow(total.count, search.page);
  const records = await db
    .select({
      id: workItem.id,
      clientId: workItem.clientId,
      clientName: client.name,
      engagementId: workItem.engagementId,
      engagementName: engagement.name,
      title: workItem.title,
      period: workItem.period,
      status: workItem.status,
      priority: workItem.priority,
      targetDate: workItem.targetDate,
      statutoryDate: workItem.statutoryDate,
      assigneeId: workItem.assigneeId,
      assigneeName: assignee.name,
      reviewerName: reviewer.name,
      version: workItem.version,
    })
    .from(workItem)
    .innerJoin(client, eq(client.id, workItem.clientId))
    .innerJoin(engagement, eq(engagement.id, workItem.engagementId))
    .leftJoin(assignee, eq(assignee.id, workItem.assigneeId))
    .leftJoin(reviewer, eq(reviewer.id, workItem.reviewerId))
    .where(conditions)
    .orderBy(
      sql`${workItem.targetDate} asc nulls last`,
      desc(workItem.createdAt),
      asc(workItem.id),
    )
    .limit(20)
    .offset(paging.offset);
  return {
    records,
    total: total.count,
    ...paging,
    q,
    status,
    priority,
    due,
    clientId,
    engagementId,
  };
}
export async function listRequests(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId),
    q = scalar(search.q).trim().slice(0, 100),
    clientId = scalar(search.clientId),
    workId = scalar(search.workId);
  const status = ["open", "closed"].includes(scalar(search.status))
    ? scalar(search.status)
    : "";
  const conditions = and(
    workScope(context),
    clientId
      ? eq(client.id, clientId)
      : search.includeArchived === "true"
        ? undefined
        : isNull(client.archivedAt),
    workId ? eq(workItem.id, workId) : undefined,
    status ? eq(documentRequest.status, status) : undefined,
    q
      ? or(
          ilike(documentRequest.title, searchPattern(q)),
          ilike(client.name, searchPattern(q)),
          ilike(workItem.title, searchPattern(q)),
        )
      : undefined,
  );
  const db = getDatabase();
  const [total] = await db
    .select({ count: count() })
    .from(documentRequest)
    .innerJoin(workItem, eq(workItem.id, documentRequest.workId))
    .innerJoin(client, eq(client.id, workItem.clientId))
    .where(conditions);
  const paging = pageWindow(total.count, search.page);
  const records = await db
    .select({
      id: documentRequest.id,
      clientId: documentRequest.clientId,
      clientName: client.name,
      workId: workItem.id,
      workTitle: workItem.title,
      title: documentRequest.title,
      status: documentRequest.status,
      required: documentRequest.required,
      minimumFiles: documentRequest.minimumFiles,
      dueDate: documentRequest.dueDate,
      version: documentRequest.version,
      fileCount: sql<number>`(select count(*)::int from document d where d.firm_id = ${documentRequest.firmId} and d.request_id = ${documentRequest.id} and d.latest_version > 0)`,
      acceptedCount: sql<number>`(select count(*)::int from document d join document_version v on v.document_id = d.id and v.ordinal = d.latest_version where d.firm_id = ${documentRequest.firmId} and d.request_id = ${documentRequest.id} and v.review_status = 'accepted')`,
    })
    .from(documentRequest)
    .innerJoin(workItem, eq(workItem.id, documentRequest.workId))
    .innerJoin(client, eq(client.id, workItem.clientId))
    .where(conditions)
    .orderBy(
      sql`${documentRequest.dueDate} asc nulls last`,
      desc(documentRequest.createdAt),
      asc(documentRequest.id),
    )
    .limit(20)
    .offset(paging.offset);
  return {
    records,
    total: total.count,
    ...paging,
    q,
    status,
    clientId,
    workId,
  };
}
export async function listDocuments(
  headers: Headers,
  firmId: string,
  search: OperationSearch,
) {
  const context = await requireFirm(headers, firmId),
    q = scalar(search.q).trim().slice(0, 100),
    clientId = scalar(search.clientId),
    workId = scalar(search.workId);
  const status = ["pending", "accepted", "replacement_requested"].includes(
    scalar(search.status),
  )
    ? scalar(search.status)
    : "";
  const conditions = and(
    scalar(search.requestId)
      ? eq(document.requestId, scalar(search.requestId))
      : undefined,
    ["support", "deliverable"].includes(scalar(search.kind))
      ? eq(document.kind, scalar(search.kind))
      : undefined,
    workScope(context),
    clientId
      ? eq(client.id, clientId)
      : search.includeArchived === "true"
        ? undefined
        : isNull(client.archivedAt),
    workId ? eq(workItem.id, workId) : undefined,
    status ? eq(documentVersion.reviewStatus, status) : undefined,
    q
      ? or(
          ilike(document.title, searchPattern(q)),
          ilike(client.name, searchPattern(q)),
          ilike(workItem.title, searchPattern(q)),
        )
      : undefined,
  );
  const db = getDatabase();
  const totals = db
    .select({ count: count() })
    .from(document)
    .innerJoin(
      documentVersion,
      and(
        eq(documentVersion.documentId, document.id),
        eq(documentVersion.ordinal, document.latestVersion),
      ),
    )
    .innerJoin(workItem, eq(workItem.id, document.workId))
    .innerJoin(client, eq(client.id, workItem.clientId))
    .where(conditions);
  const [total] = await totals,
    paging = pageWindow(total.count, search.page);
  const records = await db
    .select({
      id: document.id,
      title: document.title,
      kind: document.kind,
      clientId: document.clientId,
      clientName: client.name,
      workId: document.workId,
      workTitle: workItem.title,
      requestId: document.requestId,
      versionId: documentVersion.id,
      ordinal: documentVersion.ordinal,
      reviewStatus: documentVersion.reviewStatus,
      reviewReason: documentVersion.reviewReason,
      reviewVersion: documentVersion.version,
      originalName: documentUpload.originalName,
      contentType: documentUpload.contentType,
      size: documentUpload.size,
      createdAt: documentVersion.createdAt,
    })
    .from(document)
    .innerJoin(
      documentVersion,
      and(
        eq(documentVersion.documentId, document.id),
        eq(documentVersion.ordinal, document.latestVersion),
      ),
    )
    .innerJoin(documentUpload, eq(documentUpload.id, documentVersion.uploadId))
    .innerJoin(workItem, eq(workItem.id, document.workId))
    .innerJoin(client, eq(client.id, workItem.clientId))
    .where(conditions)
    .orderBy(desc(documentVersion.createdAt), asc(document.id))
    .limit(20)
    .offset(paging.offset);
  return {
    records,
    total: total.count,
    ...paging,
    q,
    status,
    clientId,
    workId,
  };
}
