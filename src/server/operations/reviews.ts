import "server-only";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import {
  document,
  documentRequest,
  documentVersion,
} from "../db/document-schema";
import { AccessError } from "../access";
import { inputVersion, objectInput } from "@/lib/client-validation";
import { enumValue, operationText, reviewStatuses } from "@/lib/operations";
import { canReview, requireDocument } from "./access";
import {
  assertVersion,
  lockOperationClient,
  lockWork,
  operationLog,
} from "./transactions";
export async function reviewDocumentVersion(
  headers: Headers,
  firmId: string,
  documentId: string,
  versionId: string,
  input: unknown,
) {
  const context = await requireDocument(headers, firmId, documentId),
    version = inputVersion(input),
    data = objectInput(input);
  const reviewStatus = enumValue(
    data.reviewStatus,
    reviewStatuses,
    "file review status",
  );
  if (reviewStatus === "pending")
    throw new AccessError(
      400,
      "INVALID_REVIEW",
      "Accept this version or request a replacement.",
    );
  const reviewReason = operationText(
    data.reviewReason,
    "Review reason",
    1000,
    reviewStatus === "replacement_requested",
    true,
  );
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
        "Only the assigned reviewer or a manager can review files.",
      );
    if (work.status === "cancelled")
      throw new AccessError(
        409,
        "WORK_READ_ONLY",
        "Reopen cancelled work before reviewing files.",
      );
    const [file] = await tx
      .select()
      .from(document)
      .where(and(eq(document.firmId, firmId), eq(document.id, documentId)))
      .for("update");
    if (file.requestId) {
      const [request] = await tx
        .select({ status: documentRequest.status })
        .from(documentRequest)
        .where(eq(documentRequest.id, file.requestId));
      if (request.status !== "open")
        throw new AccessError(
          409,
          "REQUEST_CLOSED",
          "Reopen this document request before changing file reviews.",
        );
    }
    const [record] = await tx
      .select()
      .from(documentVersion)
      .where(
        and(
          eq(documentVersion.firmId, firmId),
          eq(documentVersion.documentId, documentId),
          eq(documentVersion.id, versionId),
        ),
      )
      .for("update");
    if (!record)
      throw new AccessError(
        404,
        "VERSION_NOT_FOUND",
        "This file version is unavailable.",
      );
    if (record.ordinal !== file.latestVersion)
      throw new AccessError(
        409,
        "OLD_FILE_VERSION",
        "Only the latest file version can be reviewed.",
      );
    assertVersion(record, version);
    if (
      record.reviewStatus === reviewStatus &&
      record.reviewReason === reviewReason
    )
      return record;
    const [saved] = await tx
      .update(documentVersion)
      .set({
        reviewStatus,
        reviewReason,
        reviewedBy: current.account.user.id,
        reviewedAt: new Date(),
        version: record.version + 1,
      })
      .where(eq(documentVersion.id, versionId))
      .returning();
    await operationLog(
      tx,
      current,
      work.clientId,
      "document",
      documentId,
      `document.${reviewStatus}`,
    );
    return saved;
  });
}
