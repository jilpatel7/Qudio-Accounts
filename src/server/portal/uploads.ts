import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { getDatabase } from "../db";
import {
  document,
  documentRequest,
  documentUpload,
  documentVersion,
} from "../db/document-schema";
import { workItem, operationEvent } from "../db/operations-schema";
import { portalPublication } from "../db/portal-schema";
import { requestKey } from "@/lib/client-validation";
import { opaqueId } from "@/lib/operations";
import { requireMutationOrigin } from "../http";
import { putPrivateFile } from "../storage";
import { AccessError } from "../access";
import {
  consumeOperationRateLimit,
  type OperationTransaction,
} from "../operations/transactions";
import { readDocumentUpload } from "../operations/upload-body";
import {
  requireClientPortalAccess,
  lockPortalClient,
  unavailable,
  type PortalContext,
} from "./access";
import { cleanupUpload } from "../operations/uploads";

async function lockUploadTarget(
  tx: OperationTransaction,
  context: PortalContext,
  requestId: string,
  documentId: string | null,
  expected: number,
) {
  await lockPortalClient(tx, context);
  const [target] = await tx
    .select({ workId: documentRequest.workId })
    .from(documentRequest)
    .where(
      and(
        eq(documentRequest.id, requestId),
        eq(documentRequest.firmId, context.firmId),
        eq(documentRequest.clientId, context.clientId),
      ),
    );
  if (!target) throw unavailable();
  const [work] = await tx
    .select({ status: workItem.status })
    .from(workItem)
    .where(eq(workItem.id, target.workId))
    .for("update");
  const [request] = await tx
    .select({ status: documentRequest.status })
    .from(documentRequest)
    .where(eq(documentRequest.id, requestId))
    .for("update");
  const [shared] = await tx
    .select({ id: portalPublication.id })
    .from(portalPublication)
    .where(
      and(
        eq(portalPublication.requestId, requestId),
        isNull(portalPublication.withdrawnAt),
      ),
    )
    .for("share");
  if (!shared) throw unavailable();
  if (
    !work ||
    ["completed", "cancelled"].includes(work.status) ||
    request.status !== "open"
  )
    throw new AccessError(
      409,
      "REQUEST_READ_ONLY",
      "This request no longer accepts uploads.",
    );
  if (documentId) {
    const [file] = await tx
      .select({ latest: document.latestVersion })
      .from(document)
      .where(
        and(
          eq(document.id, documentId),
          eq(document.requestId, requestId),
          eq(document.firmId, context.firmId),
          eq(document.clientId, context.clientId),
        ),
      )
      .for("update");
    if (!file) throw unavailable();
    const [latest] = await tx
      .select({
        status: documentVersion.reviewStatus,
        source: documentUpload.portalSource,
      })
      .from(documentVersion)
      .innerJoin(
        documentUpload,
        eq(documentUpload.id, documentVersion.uploadId),
      )
      .where(
        and(
          eq(documentVersion.documentId, documentId),
          eq(documentVersion.ordinal, file.latest),
        ),
      );
    if (
      file.latest !== expected ||
      !latest?.source ||
      latest.status !== "replacement_requested"
    )
      throw new AccessError(
        409,
        "STALE_FILE",
        "A replacement is allowed only for the current file version when requested by the firm. Reload before trying again.",
      );
  }
  return target.workId;
}
export async function uploadPortalDocument(
  request: Request,
  firmId: string,
  clientId: string,
  requestId: string,
) {
  requireMutationOrigin(request);
  const context = await requireClientPortalAccess(
    request.headers,
    firmId,
    clientId,
  );
  const { form, contents, profile, checksum } =
    await readDocumentUpload(request);
  const key = requestKey({ requestId: form.get("requestKey") }),
    documentId = opaqueId(form.get("documentId"), "Document"),
    expected = Number(form.get("expectedVersion") ?? 0);
  if (!Number.isSafeInteger(expected) || expected < 0)
    throw new AccessError(
      400,
      "INVALID_VERSION",
      "Reload the file before uploading.",
    );
  const db = getDatabase();
  const reservation = await db.transaction(async (tx) => {
    await lockPortalClient(tx, context);
    const [existing] = await tx
      .select()
      .from(documentUpload)
      .where(
        and(
          eq(documentUpload.firmId, firmId),
          eq(documentUpload.requestKey, key),
        ),
      )
      .for("update");
    if (existing) {
      if (
        existing.clientId !== clientId ||
        existing.requestId !== requestId ||
        existing.uploadedBy !== context.account.user.id ||
        !existing.portalSource ||
        existing.checksum !== checksum ||
        existing.originalName !== profile.originalName ||
        (documentId && existing.documentId !== documentId)
      )
        throw new AccessError(
          409,
          "UPLOAD_KEY_USED",
          "Start a new upload for this file.",
        );
      // Even idempotent retries require current sharing and writable request state.
      await lockUploadTarget(tx, context, requestId, null, 0);
      if (existing.state !== "published")
        throw new AccessError(
          409,
          "UPLOAD_PENDING",
          "This attempt is still processing. Try a fresh upload shortly.",
        );
      return existing;
    }
    const workId = await lockUploadTarget(
      tx,
      context,
      requestId,
      documentId,
      expected,
    );
    await consumeOperationRateLimit(
      tx,
      context.account.user.id,
      "portal-uploads",
      10,
    );
    const id = randomUUID();
    const [saved] = await tx
      .insert(documentUpload)
      .values({
        id,
        firmId,
        clientId,
        workId,
        requestId,
        requestKey: key,
        documentId: documentId ?? randomUUID(),
        kind: "support",
        storageKey: `${firmId}/${randomUUID()}/${id}`,
        ...profile,
        checksum,
        uploadedBy: context.account.user.id,
        portalSource: true,
      })
      .returning();
    return saved;
  });
  if (reservation.state === "published")
    return { documentId: reservation.documentId };
  try {
    await putPrivateFile(reservation.storageKey, contents, profile.contentType);
    const fresh = await requireClientPortalAccess(
      request.headers,
      firmId,
      clientId,
    );
    await db.transaction(async (tx) => {
      await lockUploadTarget(tx, fresh, requestId, documentId, expected);
      const [upload] = await tx
        .select()
        .from(documentUpload)
        .where(eq(documentUpload.id, reservation.id))
        .for("update");
      if (upload.state !== "pending")
        throw new AccessError(409, "UPLOAD_EXPIRED", "Try a fresh upload.");
      if (!documentId)
        await tx.insert(document).values({
          id: upload.documentId,
          firmId,
          clientId,
          workId: upload.workId,
          requestId,
          kind: "support",
          title: profile.originalName,
          createdBy: context.account.user.id,
        });
      const [logical] = await tx
        .select({ latest: document.latestVersion })
        .from(document)
        .where(eq(document.id, upload.documentId))
        .for("update");
      const ordinal = logical.latest + 1;
      await tx.insert(documentVersion).values({
        id: randomUUID(),
        firmId,
        clientId,
        workId: upload.workId,
        documentId: upload.documentId,
        uploadId: upload.id,
        ordinal,
      });
      await tx
        .update(document)
        .set({ latestVersion: ordinal })
        .where(eq(document.id, upload.documentId));
      await tx
        .update(documentUpload)
        .set({ state: "published" })
        .where(eq(documentUpload.id, upload.id));
      await tx.insert(operationEvent).values({
        id: randomUUID(),
        firmId,
        clientId,
        entityType: "document",
        entityId: upload.documentId,
        action: "document.portal_uploaded",
        actorId: context.account.user.id,
      });
    });
    return { documentId: reservation.documentId };
  } catch (error) {
    await cleanupUpload(reservation).catch(() => undefined);
    if (error instanceof AccessError) throw error;
    throw new AccessError(
      503,
      "UPLOAD_FAILED",
      "The file was not published. Try a fresh upload shortly.",
    );
  }
}
