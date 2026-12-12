import "server-only";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { documentVersion, documentUpload } from "../db/document-schema";
import { AccessError } from "../access";
import { requireDocument } from "./access";
import { getPrivateFile } from "../storage";
export async function downloadDocument(
  headers: Headers,
  firmId: string,
  documentId: string,
  versionId: string,
) {
  await requireDocument(headers, firmId, documentId);
  const [row] = await getDatabase()
    .select({
      key: documentUpload.storageKey,
      name: documentUpload.originalName,
      size: documentUpload.size,
    })
    .from(documentVersion)
    .innerJoin(documentUpload, eq(documentUpload.id, documentVersion.uploadId))
    .where(
      and(
        eq(documentVersion.firmId, firmId),
        eq(documentVersion.documentId, documentId),
        eq(documentVersion.id, versionId),
        eq(documentUpload.state, "published"),
      ),
    )
    .limit(1);
  if (!row)
    throw new AccessError(
      404,
      "FILE_NOT_FOUND",
      "This file version is unavailable.",
    );
  return privateDownload(row);
}
export async function privateDownload(row: {
  key: string;
  name: string;
  size: number;
}) {
  try {
    const object = await getPrivateFile(row.key);
    if (!object.Body) throw new Error();
    const fallback = row.name.replace(/[^a-zA-Z0-9._ -]/g, "_");
    return new Response(object.Body.transformToWebStream(), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(row.size),
        "Content-Disposition": `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(row.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    throw new AccessError(
      503,
      "STORAGE_UNAVAILABLE",
      "This file is temporarily unavailable. Try again shortly.",
    );
  }
}
