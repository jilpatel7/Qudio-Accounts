import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import {
  document,
  documentRequest,
  documentUpload,
  documentVersion,
} from "../db/document-schema";
import { AccessError } from "../access";
import { opaqueId } from "@/lib/operations";
import { requestKey } from "@/lib/client-validation";
import { MAX_FILE_BYTES, validateDocumentFile } from "@/lib/document-files";
import { readBoundedBody, requireMutationOrigin } from "../http";
import { putPrivateFile, deletePrivateFile } from "../storage";
import { canPrepare, canReview, requireWork } from "./access";
import {
  consumeOperationRateLimit,
  lockOperationClient,
  lockWork,
  operationLog,
  type OperationTransaction,
} from "./transactions";
type Upload = typeof documentUpload.$inferSelect;
async function checkTarget(
  tx: OperationTransaction,
  context: Awaited<ReturnType<typeof requireWork>>,
  target: {
    requestId: string | null;
    documentId?: string | null;
    kind: string;
  },
) {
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
  if (
    work.status === "cancelled" ||
    (work.status === "completed" &&
      (target.kind !== "deliverable" || !canReview(current, work)))
  )
    throw new AccessError(
      409,
      "WORK_READ_ONLY",
      "Reopen work before uploading supporting files.",
    );
  if (!canPrepare(current, work) && !canReview(current, work))
    throw new AccessError(
      403,
      "UPLOAD_FORBIDDEN",
      "You cannot upload files for this work.",
    );
  if (target.kind === "support") {
    const [request] = await tx
      .select()
      .from(documentRequest)
      .where(
        and(
          eq(documentRequest.id, target.requestId!),
          eq(documentRequest.firmId, current.workspace.id),
          eq(documentRequest.workId, work.id),
        ),
      )
      .for("update");
    if (!request)
      throw new AccessError(
        404,
        "REQUEST_NOT_FOUND",
        "This document request is unavailable.",
      );
    if (request.status !== "open")
      throw new AccessError(
        409,
        "REQUEST_CLOSED",
        "Reopen the document request before uploading files.",
      );
  }
  if (target.documentId) {
    const [file] = await tx
      .select()
      .from(document)
      .where(
        and(
          eq(document.id, target.documentId),
          eq(document.firmId, current.workspace.id),
          eq(document.workId, work.id),
        ),
      )
      .for("update");
    if (
      !file ||
      file.requestId !== target.requestId ||
      file.kind !== target.kind
    )
      throw new AccessError(
        404,
        "DOCUMENT_NOT_FOUND",
        "This file is unavailable in this work/request.",
      );
  }
  return current;
}
export async function uploadDocument(
  request: Request,
  firmId: string,
  workId: string,
) {
  requireMutationOrigin(request);
  const context = await requireWork(request.headers, firmId, workId),
    contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;"))
    throw new AccessError(
      415,
      "MULTIPART_REQUIRED",
      "Choose a file to upload.",
    );
  const bytes = await readBoundedBody(request, MAX_FILE_BYTES + 65_536);
  let form: FormData;
  try {
    form = await new Response(bytes, {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    throw new AccessError(
      400,
      "INVALID_UPLOAD",
      "The upload could not be read.",
    );
  }
  const file = form.get("file");
  if (!(file instanceof File) || form.getAll("file").length !== 1)
    throw new AccessError(
      400,
      "ONE_FILE_REQUIRED",
      "Choose one file at a time.",
    );
  const contents = new Uint8Array(await file.arrayBuffer()),
    profile = validateDocumentFile(file.name, contents),
    checksum = createHash("sha256").update(contents).digest("hex");
  const key = requestKey({ requestId: form.get("requestKey") }),
    requestId = opaqueId(form.get("requestId"), "Document request"),
    documentId = opaqueId(form.get("documentId"), "File");
  const kind = form.get("kind");
  if (
    (kind !== "support" && kind !== "deliverable") ||
    (kind === "support" ? !requestId : !!requestId)
  )
    throw new AccessError(
      400,
      "INVALID_FILE_KIND",
      "Supporting files need a document request; deliverables belong directly to work.",
    );
  const db = getDatabase();
  const reservation = await db.transaction(async (tx) => {
    const current = await checkTarget(tx, context, {
      requestId,
      documentId,
      kind,
    });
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
        existing.workId !== workId ||
        existing.requestId !== requestId ||
        existing.kind !== kind ||
        (documentId && existing.documentId !== documentId) ||
        existing.checksum !== checksum ||
        existing.originalName !== profile.originalName ||
        existing.uploadedBy !== current.account.user.id
      )
        throw new AccessError(
          409,
          "UPLOAD_KEY_USED",
          "Start a new upload for this file.",
        );
      if (existing.state !== "published")
        throw new AccessError(
          409,
          "UPLOAD_IN_PROGRESS",
          "This upload is processing or needs a fresh attempt.",
        );
      return existing;
    }
    await consumeOperationRateLimit(tx, current.account.user.id, "uploads", 10);
    const id = randomUUID();
    const [saved] = await tx
      .insert(documentUpload)
      .values({
        id,
        firmId,
        clientId: context.record.clientId,
        workId,
        requestKey: key,
        requestId,
        documentId: documentId ?? randomUUID(),
        kind,
        storageKey: `${firmId}/${randomUUID()}/${id}`,
        ...profile,
        checksum,
        uploadedBy: current.account.user.id,
      })
      .returning();
    return saved;
  });
  if (reservation.state === "published")
    return { documentId: reservation.documentId };
  try {
    await putPrivateFile(reservation.storageKey, contents, profile.contentType);
    const fresh = await requireWork(request.headers, firmId, workId);
    await db.transaction(async (tx) => {
      const current = await checkTarget(tx, fresh, {
        requestId,
        documentId,
        kind,
      });
      const [upload] = await tx
        .select()
        .from(documentUpload)
        .where(eq(documentUpload.id, reservation.id))
        .for("update");
      if (upload.state !== "pending")
        throw new AccessError(
          409,
          "UPLOAD_EXPIRED",
          "Please upload the file again.",
        );
      if (!documentId)
        await tx.insert(document).values({
          id: upload.documentId,
          firmId,
          clientId: upload.clientId,
          workId,
          requestId,
          kind,
          title: upload.originalName,
          createdBy: current.account.user.id,
        });
      const [logical] = await tx
        .select()
        .from(document)
        .where(eq(document.id, upload.documentId))
        .for("update");
      const ordinal = logical.latestVersion + 1;
      await tx.insert(documentVersion).values({
        id: randomUUID(),
        firmId,
        clientId: upload.clientId,
        workId,
        documentId: logical.id,
        uploadId: upload.id,
        ordinal,
      });
      await tx
        .update(document)
        .set({ latestVersion: ordinal })
        .where(eq(document.id, logical.id));
      await tx
        .update(documentUpload)
        .set({ state: "published" })
        .where(eq(documentUpload.id, upload.id));
      await operationLog(
        tx,
        current,
        upload.clientId,
        "document",
        logical.id,
        ordinal === 1 ? "document.uploaded" : "document.version_uploaded",
      );
    });
    return { documentId: reservation.documentId };
  } catch (error) {
    await cleanupUpload(reservation).catch(() => undefined);
    if (error instanceof AccessError) throw error;
    throw new AccessError(
      503,
      "STORAGE_UNAVAILABLE",
      "The file was not published. Check storage and try a fresh upload.",
    );
  }
}
async function cleanupUpload(upload: Upload) {
  const db = getDatabase();
  const [claimed] = await db
    .update(documentUpload)
    .set({ state: "cleanup" })
    .where(
      and(
        eq(documentUpload.id, upload.id),
        eq(documentUpload.state, "pending"),
      ),
    )
    .returning({ id: documentUpload.id });
  if (!claimed) return;
  await deletePrivateFile(upload.storageKey);
  await db
    .update(documentUpload)
    .set({ state: "deleted" })
    .where(
      and(
        eq(documentUpload.id, upload.id),
        eq(documentUpload.state, "cleanup"),
      ),
    );
}
