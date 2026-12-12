import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { getDatabase } from "../db";
import { portalPublication } from "../db/portal-schema";
import { workItem } from "../db/operations-schema";
import {
  document,
  documentRequest,
  documentUpload,
  documentVersion,
} from "../db/document-schema";
import { invoice } from "../db/billing-schema";
import { requireManager, lockFirmManager } from "../management/access";
import {
  lockOperationClient,
  operationLog,
  assertVersion,
} from "../operations/transactions";
import { AccessError } from "../access";
import { objectInput, inputVersion } from "@/lib/client-validation";
import {
  operationText,
  operationDate,
  opaqueId,
  enumValue,
} from "@/lib/operations";
import { portalKinds, portalStatuses, type PortalKind } from "@/lib/portal";
import { notifyPublication } from "./mail";

export const resourceColumn = {
  work: portalPublication.workId,
  request: portalPublication.requestId,
  version: portalPublication.versionId,
  invoice: portalPublication.invoiceId,
};
export async function publicationFor(
  firmId: string,
  kind: PortalKind,
  id: string,
) {
  const [record] = await getDatabase()
    .select()
    .from(portalPublication)
    .where(
      and(eq(portalPublication.firmId, firmId), eq(resourceColumn[kind], id)),
    )
    .limit(1);
  return record ?? null;
}
export async function savePublication(
  headers: Headers,
  firmId: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    data = objectInput(input);
  const kind = data.kind as PortalKind;
  if (!portalKinds.includes(kind))
    throw new AccessError(400, "INVALID_KIND", "Choose a sharing resource.");
  const id = opaqueId(data.resourceId, "Resource", true)!,
    clientId = opaqueId(data.clientId, "Client", true)!;
  if (data.action !== "publish" && data.action !== "withdraw")
    throw new AccessError(
      400,
      "INVALID_ACTION",
      "Publish or withdraw this record.",
    );
  const title = operationText(
      data.title,
      "Client-facing title",
      200,
      data.action === "publish",
    ),
    summary = operationText(
      data.summary,
      "Client-facing description",
      4000,
      false,
      true,
    ),
    publicDate = operationDate(data.publicDate, "Public date"),
    publicStatus = enumValue(
      data.publicStatus ?? "in_progress",
      portalStatuses,
      "Public status",
    );
  return getDatabase().transaction(async (tx) => {
    const manager = await lockFirmManager(tx, context);
    await lockOperationClient(tx, manager, clientId, true);
    // Lock the real target to serialize sharing against staff edits and file review.
    if (kind === "work") {
      const [row] = await tx
        .select({ id: workItem.id })
        .from(workItem)
        .where(
          and(
            eq(workItem.id, id),
            eq(workItem.firmId, firmId),
            eq(workItem.clientId, clientId),
          ),
        )
        .for("update");
      if (!row) throw new AccessError(404, "NOT_FOUND", "Work is unavailable.");
    } else if (kind === "request") {
      const [row] = await tx
        .select({ id: documentRequest.id })
        .from(documentRequest)
        .where(
          and(
            eq(documentRequest.id, id),
            eq(documentRequest.firmId, firmId),
            eq(documentRequest.clientId, clientId),
          ),
        )
        .for("update");
      if (!row)
        throw new AccessError(404, "NOT_FOUND", "Request is unavailable.");
    } else if (kind === "version") {
      const [row] = await tx
        .select({ id: documentVersion.id })
        .from(documentVersion)
        .innerJoin(
          documentUpload,
          eq(documentUpload.id, documentVersion.uploadId),
        )
        .where(
          and(
            eq(documentVersion.id, id),
            eq(documentVersion.firmId, firmId),
            eq(documentVersion.clientId, clientId),
            eq(documentUpload.state, "published"),
          ),
        )
        .for("update", { of: documentVersion });
      if (!row)
        throw new AccessError(404, "NOT_FOUND", "File version is unavailable.");
      // Staff-added support is released only alongside a shared request.
      const [file] = await tx
        .select({ requestId: document.requestId })
        .from(documentVersion)
        .innerJoin(document, eq(document.id, documentVersion.documentId))
        .where(eq(documentVersion.id, id));
      if (file.requestId && data.action === "publish") {
        const [shared] = await tx
          .select({ id: portalPublication.id })
          .from(portalPublication)
          .where(
            and(
              eq(portalPublication.requestId, file.requestId),
              isNull(portalPublication.withdrawnAt),
            ),
          );
        if (!shared)
          throw new AccessError(
            409,
            "SHARE_REQUEST_FIRST",
            "Publish the document request before sharing its supporting files.",
          );
      }
    } else {
      const [row] = await tx
        .select({ state: invoice.state, number: invoice.number })
        .from(invoice)
        .where(
          and(
            eq(invoice.id, id),
            eq(invoice.firmId, firmId),
            eq(invoice.clientId, clientId),
          ),
        )
        .for("update");
      if (!row || row.state === "draft" || !row.number)
        throw new AccessError(
          409,
          "ISSUE_FIRST",
          "Only issued invoices can be shared.",
        );
    }
    const [existing] = await tx
      .select()
      .from(portalPublication)
      .where(eq(resourceColumn[kind], id))
      .for("update");
    if (existing && data.version === 0)
      throw new AccessError(
        409,
        "STALE_PUBLICATION",
        "This record was already shared. Reload before saving.",
      );
    if (existing) assertVersion(existing, inputVersion(data));
    else if (data.version !== 0)
      throw new AccessError(
        409,
        "STALE_PUBLICATION",
        "Reload before sharing this record.",
      );
    if (!existing && data.action === "withdraw")
      throw new AccessError(
        409,
        "NOT_SHARED",
        "This record has not been shared.",
      );
    const values = {
      title: title ?? existing?.title ?? "",
      summary,
      publicDate,
      publicStatus,
      withdrawnAt: data.action === "withdraw" ? new Date() : null,
      publishedBy: context.account.user.id,
      updatedAt: new Date(),
    };
    const [saved] = existing
      ? await tx
          .update(portalPublication)
          .set({ ...values, version: existing.version + 1 })
          .where(eq(portalPublication.id, existing.id))
          .returning()
      : await tx
          .insert(portalPublication)
          .values({
            id: randomUUID(),
            firmId,
            clientId,
            [`${kind}Id`]: id,
            ...values,
          })
          .returning();
    await operationLog(
      tx,
      manager,
      clientId,
      "portal",
      saved.id,
      data.action === "publish" ? "portal.published" : "portal.withdrawn",
    );
    if (data.action === "publish") await notifyPublication(tx, saved);
    return { id: saved.id, version: saved.version };
  });
}
