import "server-only";
import { and, count, desc, eq, ilike, isNotNull, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import { portalPublication as p } from "../db/portal-schema";
import {
  document,
  documentRequest,
  documentUpload,
  documentVersion,
} from "../db/document-schema";
import { workItem } from "../db/operations-schema";
import { invoice, invoicePayment } from "../db/billing-schema";
import { paidFor } from "../billing/reads";
import {
  pageWindow,
  scalar,
  searchPattern,
  type OperationSearch,
} from "../operations/reads";
import {
  requireClientPortalAccess,
  unavailable,
  type PortalContext,
} from "./access";
import { visiblePublication } from "./visibility";

export function publicationScope(context: PortalContext) {
  return and(
    eq(p.firmId, context.firmId),
    eq(p.clientId, context.clientId),
    visiblePublication(),
  );
}
export async function portalList(
  context: PortalContext,
  section: string,
  search: OperationSearch,
) {
  const kind =
    section === "work"
      ? isNotNull(p.workId)
      : section === "requests"
        ? isNotNull(p.requestId)
        : section === "billing"
          ? isNotNull(p.invoiceId)
          : section === "documents"
            ? isNotNull(p.versionId)
            : undefined;
  const q = scalar(search.q).trim().slice(0, 100);
  const scope = and(
    publicationScope(context),
    kind,
    q ? ilike(p.title, searchPattern(q)) : undefined,
  );
  const db = getDatabase(),
    [total] = await db.select({ count: count() }).from(p).where(scope),
    paging = pageWindow(total.count, search.page);
  const records = await db
    .select({
      id: p.id,
      title: p.title,
      summary: p.summary,
      publicStatus: p.publicStatus,
      publicDate: p.publicDate,
      workId: p.workId,
      requestId: p.requestId,
      versionId: p.versionId,
      invoiceId: p.invoiceId,
      updatedAt: p.updatedAt,
      invoiceState: invoice.state,
      invoiceTotal: invoice.total,
      invoicePaid: paidFor,
      invoiceDueDate: invoice.dueDate,
    })
    .from(p)
    .leftJoin(invoice, eq(invoice.id, p.invoiceId))
    .where(scope)
    .orderBy(desc(p.updatedAt), p.id)
    .limit(20)
    .offset(paging.offset);
  return { records, total: total.count, ...paging };
}
export async function portalSummary(context: PortalContext) {
  const db = getDatabase();
  // Join requests so request_id cannot bind to the inner table's idempotency key.
  const [summary] = await db
    .select({
      requests: sql<number>`count(*) filter(where ${documentRequest.status}='open')::int`,
      work: sql<number>`count(*) filter(where ${p.workId} is not null and ${p.publicStatus} not in ('completed','cancelled'))::int`,
    })
    .from(p)
    .leftJoin(documentRequest, eq(documentRequest.id, p.requestId))
    .where(publicationScope(context));
  const [files] = await db
    .select({ count: count() })
    .from(documentVersion)
    .innerJoin(document, eq(document.id, documentVersion.documentId))
    .innerJoin(documentUpload, eq(documentUpload.id, documentVersion.uploadId))
    .where(visibleFileVersion(context));
  const [billing] = await db
    .select({
      outstanding: sql<number>`coalesce(sum(${invoice.total}-${paidFor}),0)::bigint::float8`,
    })
    .from(invoice)
    .innerJoin(p, eq(p.invoiceId, invoice.id))
    .where(and(publicationScope(context), eq(invoice.state, "issued")));
  return {
    ...summary,
    documents: files.count,
    outstanding: billing.outstanding,
  };
}
export async function sharedRequest(context: PortalContext, id: string) {
  const [record] = await getDatabase()
    .select({
      id: documentRequest.id,
      title: p.title,
      instructions: p.summary,
      dueDate: p.publicDate,
      status: documentRequest.status,
      minimumFiles: documentRequest.minimumFiles,
      acceptsUploads: sql<boolean>`${documentRequest.status}='open' and ${workItem.status} not in ('completed','cancelled')`,
    })
    .from(documentRequest)
    .innerJoin(p, eq(p.requestId, documentRequest.id))
    .innerJoin(workItem, eq(workItem.id, documentRequest.workId))
    .where(and(publicationScope(context), eq(documentRequest.id, id)))
    .limit(1);
  if (!record) throw unavailable();
  return record;
}
// Portal uploads are visible in a shared request; staff-added versions require explicit release.
export function visibleFileVersion(context: PortalContext) {
  return and(
    eq(documentVersion.firmId, context.firmId),
    eq(documentVersion.clientId, context.clientId),
    eq(documentUpload.state, "published"),
    sql`((${documentUpload.portalSource}=true and ${document.requestId} is not null and exists(select 1 from portal_publication rp where rp.request_id=${document.requestId} and rp.withdrawn_at is null)) or exists(select 1 from portal_publication where ${p.versionId}=${documentVersion.id} and ${visiblePublication()}))`,
  );
}
export async function portalFiles(
  context: PortalContext,
  requestId: string | null,
  search: OperationSearch,
) {
  const scope = and(
    visibleFileVersion(context),
    requestId ? eq(document.requestId, requestId) : undefined,
  );
  const db = getDatabase(),
    [total] = await db
      .select({ count: count() })
      .from(documentVersion)
      .innerJoin(document, eq(document.id, documentVersion.documentId))
      .innerJoin(
        documentUpload,
        eq(documentUpload.id, documentVersion.uploadId),
      )
      .where(scope),
    paging = pageWindow(total.count, search.page);
  const records = await db
    .select({
      id: documentVersion.id,
      documentId: document.id,
      requestId: document.requestId,
      ordinal: documentVersion.ordinal,
      canReplace: sql<boolean>`${documentVersion.ordinal}=${document.latestVersion} and ${documentUpload.portalSource}=true and ${documentVersion.reviewStatus}='replacement_requested'`,
      reviewStatus: documentVersion.reviewStatus,
      name: documentUpload.originalName,
      size: documentUpload.size,
      portalSource: documentUpload.portalSource,
      createdAt: documentVersion.createdAt,
      feedback: sql<
        string | null
      >`(select ${p.summary} from portal_publication where ${p.versionId}=${documentVersion.id} and ${visiblePublication()} limit 1)`,
    })
    .from(documentVersion)
    .innerJoin(document, eq(document.id, documentVersion.documentId))
    .innerJoin(documentUpload, eq(documentUpload.id, documentVersion.uploadId))
    .where(scope)
    .orderBy(desc(documentVersion.createdAt), documentVersion.id)
    .limit(20)
    .offset(paging.offset);
  return { records, total: total.count, ...paging };
}
export async function portalInvoice(
  context: PortalContext,
  id: string,
  page?: string,
) {
  const db = getDatabase();
  const [record] = await db
    .select({
      id: invoice.id,
      number: invoice.number,
      state: invoice.state,
      issuedOn: invoice.issuedOn,
      dueDate: invoice.dueDate,
      placeOfSupply: invoice.placeOfSupply,
      seller: invoice.seller,
      buyer: invoice.buyer,
      lines: invoice.lines,
      subtotal: invoice.subtotal,
      discount: invoice.discount,
      cgst: invoice.cgst,
      sgst: invoice.sgst,
      igst: invoice.igst,
      total: invoice.total,
      paymentInstructions: invoice.paymentInstructions,
      paid: paidFor,
    })
    .from(invoice)
    .innerJoin(p, eq(p.invoiceId, invoice.id))
    .where(and(publicationScope(context), eq(invoice.id, id)))
    .limit(1);
  if (!record) throw unavailable();
  const condition = and(
    eq(invoicePayment.firmId, context.firmId),
    eq(invoicePayment.invoiceId, id),
  );
  const [total] = await db
      .select({ count: count() })
      .from(invoicePayment)
      .where(condition),
    paging = pageWindow(total.count, page);
  const payments = await db
    .select({
      id: invoicePayment.id,
      amount: invoicePayment.amount,
      paidOn: invoicePayment.paidOn,
      method: invoicePayment.method,
      reversedAt: invoicePayment.reversedAt,
    })
    .from(invoicePayment)
    .where(condition)
    .orderBy(desc(invoicePayment.createdAt), invoicePayment.id)
    .limit(20)
    .offset(paging.offset);
  return { record, payments, total: total.count, ...paging };
}
export async function sharedWork(context: PortalContext, id: string) {
  const [row] = await getDatabase()
    .select({
      title: p.title,
      summary: p.summary,
      status: p.publicStatus,
      date: p.publicDate,
      period: workItem.period,
    })
    .from(p)
    .innerJoin(workItem, eq(workItem.id, p.workId))
    .where(and(publicationScope(context), eq(p.workId, id)))
    .limit(1);
  if (!row) throw unavailable();
  return row;
}
export async function publicationDestination(
  headers: Headers,
  firmId: string,
  clientId: string,
  id: string,
) {
  const context = await requireClientPortalAccess(headers, firmId, clientId);
  const [row] = await getDatabase()
    .select({
      workId: p.workId,
      requestId: p.requestId,
      versionId: p.versionId,
      invoiceId: p.invoiceId,
    })
    .from(p)
    .where(and(publicationScope(context), eq(p.id, id)));
  if (!row) throw unavailable();
  return row;
}
