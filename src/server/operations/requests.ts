import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "../db";
import {
  document,
  documentRequest,
  documentVersion,
} from "../db/document-schema";
import { AccessError } from "../access";
import { inputVersion, objectInput, requestKey } from "@/lib/client-validation";
import { requestProfile } from "@/lib/operations";
import {
  canPrepare,
  canReview,
  requireDocumentRequest,
  requireWork,
} from "./access";
import {
  assertVersion,
  lockOperationClient,
  lockWork,
  operationLog,
  type OperationTransaction,
} from "./transactions";
export async function requestProgress(
  tx: OperationTransaction | ReturnType<typeof getDatabase>,
  firmId: string,
  requestId: string,
) {
  const [progress] = await tx
    .select({
      total: sql<number>`count(*)::int`,
      accepted: sql<number>`count(*) filter(where ${documentVersion.reviewStatus} = 'accepted')::int`,
      pending: sql<number>`count(*) filter(where ${documentVersion.reviewStatus} = 'pending')::int`,
      replacement: sql<number>`count(*) filter(where ${documentVersion.reviewStatus} = 'replacement_requested')::int`,
    })
    .from(document)
    .innerJoin(
      documentVersion,
      and(
        eq(documentVersion.documentId, document.id),
        eq(documentVersion.ordinal, document.latestVersion),
      ),
    )
    .where(and(eq(document.firmId, firmId), eq(document.requestId, requestId)));
  return progress;
}
export async function createRequest(
  headers: Headers,
  firmId: string,
  workId: string,
  input: unknown,
) {
  const context = await requireWork(headers, firmId, workId),
    profile = requestProfile(input),
    key = requestKey(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        context.record.clientId,
      ),
      work = await lockWork(tx, current, workId, context.record.clientId);
    if (!canPrepare(current, work) && !canReview(current, work))
      throw new AccessError(
        403,
        "REQUEST_FORBIDDEN",
        "You cannot create requests for this work.",
      );
    if (["completed", "cancelled"].includes(work.status))
      throw new AccessError(
        409,
        "WORK_READ_ONLY",
        "Reopen this work before adding document requests.",
      );
    const [created] = await tx
      .insert(documentRequest)
      .values({
        id: randomUUID(),
        firmId,
        clientId: work.clientId,
        workId,
        requestId: key,
        ...profile,
        createdBy: current.account.user.id,
      })
      .onConflictDoNothing({
        target: [documentRequest.firmId, documentRequest.requestId],
      })
      .returning();
    if (created) {
      await operationLog(
        tx,
        current,
        work.clientId,
        "request",
        created.id,
        "request.created",
      );
      return created;
    }
    const [existing] = await tx
      .select()
      .from(documentRequest)
      .where(
        and(
          eq(documentRequest.firmId, firmId),
          eq(documentRequest.requestId, key),
        ),
      )
      .limit(1);
    if (
      !existing ||
      existing.workId !== workId ||
      Object.entries(profile).some(
        ([key, value]) => existing[key as keyof typeof existing] !== value,
      )
    )
      throw new AccessError(
        409,
        "REQUEST_ALREADY_USED",
        "This creation request was already used. Refresh and try again.",
      );
    return existing;
  });
}
export async function updateRequest(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireDocumentRequest(headers, firmId, id),
    profile = requestProfile(input),
    version = inputVersion(input);
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        context.record.clientId,
      ),
      work = await lockWork(
        tx,
        current,
        context.record.id,
        context.record.clientId,
      );
    const [record] = await tx
      .select()
      .from(documentRequest)
      .where(
        and(eq(documentRequest.id, id), eq(documentRequest.firmId, firmId)),
      )
      .for("update");
    assertVersion(record, version);
    if (
      record.status !== "open" ||
      ["completed", "cancelled"].includes(work.status)
    )
      throw new AccessError(
        409,
        "REQUEST_READ_ONLY",
        "Reopen the work/request before changing it.",
      );
    if (
      !canReview(current, work) &&
      (profile.minimumFiles !== record.minimumFiles ||
        profile.required !== record.required)
    )
      throw new AccessError(
        403,
        "REVIEWER_REQUIRED",
        "Only a reviewer or manager can change document completion requirements.",
      );
    if (
      Object.entries(profile).every(
        ([key, value]) => record[key as keyof typeof record] === value,
      )
    )
      return record;
    const [saved] = await tx
      .update(documentRequest)
      .set({ ...profile, version: record.version + 1, updatedAt: new Date() })
      .where(eq(documentRequest.id, id))
      .returning();
    await operationLog(
      tx,
      current,
      work.clientId,
      "request",
      id,
      "request.updated",
    );
    return saved;
  });
}
export async function setRequestStatus(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireDocumentRequest(headers, firmId, id),
    version = inputVersion(input),
    status = objectInput(input).status;
  if (status !== "open" && status !== "closed")
    throw new AccessError(400, "INVALID_STATUS", "Choose open or closed.");
  return getDatabase().transaction(async (tx) => {
    const current = await lockOperationClient(
        tx,
        context,
        context.record.clientId,
      ),
      work = await lockWork(
        tx,
        current,
        context.record.id,
        context.record.clientId,
      );
    if (!canReview(current, work))
      throw new AccessError(
        403,
        "REVIEWER_REQUIRED",
        "Only the reviewer or a manager can close or reopen requests.",
      );
    if (
      work.status === "cancelled" ||
      (status === "open" && work.status === "completed")
    )
      throw new AccessError(
        409,
        "WORK_READ_ONLY",
        "Reopen the work before reopening its document requests.",
      );
    const [record] = await tx
      .select()
      .from(documentRequest)
      .where(
        and(eq(documentRequest.id, id), eq(documentRequest.firmId, firmId)),
      )
      .for("update");
    assertVersion(record, version);
    if (record.status === status) return record;
    if (status === "closed") {
      const progress = await requestProgress(tx, firmId, id);
      if (
        progress.accepted < record.minimumFiles ||
        progress.pending ||
        progress.replacement
      )
        throw new AccessError(
          409,
          "DOCUMENTS_NOT_ACCEPTED",
          "Accept the required number of files and resolve all pending/replacement files before closing this request.",
        );
    }
    const [saved] = await tx
      .update(documentRequest)
      .set({ status, version: record.version + 1, updatedAt: new Date() })
      .where(eq(documentRequest.id, id))
      .returning();
    await operationLog(
      tx,
      current,
      work.clientId,
      "request",
      id,
      `request.${status}`,
    );
    return saved;
  });
}
