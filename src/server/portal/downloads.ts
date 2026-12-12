import "server-only";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import {
  document,
  documentUpload,
  documentVersion,
} from "../db/document-schema";
import { firmPreferences } from "../db/settings-schema";
import { requireClientPortalAccess, unavailable } from "./access";
import { visibleFileVersion } from "./reads";
import { privateDownload } from "../operations/downloads";
import { getPrivateFile } from "../storage";
import { AccessError } from "../access";

export async function portalDownload(
  headers: Headers,
  firmId: string,
  clientId: string,
  versionId: string,
) {
  const context = await requireClientPortalAccess(headers, firmId, clientId);
  const [row] = await getDatabase()
    .select({
      key: documentUpload.storageKey,
      name: documentUpload.originalName,
      size: documentUpload.size,
    })
    .from(documentVersion)
    .innerJoin(document, eq(document.id, documentVersion.documentId))
    .innerJoin(documentUpload, eq(documentUpload.id, documentVersion.uploadId))
    .where(and(eq(documentVersion.id, versionId), visibleFileVersion(context)))
    .limit(1);
  if (!row) throw unavailable();
  return privateDownload(row);
}
export async function portalLogo(
  headers: Headers,
  firmId: string,
  clientId: string,
) {
  await requireClientPortalAccess(headers, firmId, clientId);
  const [row] = await getDatabase()
    .select({ key: firmPreferences.logoKey, type: firmPreferences.logoType })
    .from(firmPreferences)
    .where(eq(firmPreferences.firmId, firmId));
  if (!row?.key || !row.type) throw unavailable();
  try {
    const object = await getPrivateFile(row.key);
    if (!object.Body) throw new Error();
    return new Response(object.Body.transformToWebStream(), {
      headers: {
        "Content-Type": row.type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    throw new AccessError(
      503,
      "STORAGE_UNAVAILABLE",
      "Logo temporarily unavailable.",
    );
  }
}
