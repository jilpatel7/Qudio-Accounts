import { requireClientPortalAccess, unavailable } from "@/server/portal/access";
import {
  portalList,
  portalSummary,
  portalFiles,
  sharedRequest,
  sharedWork,
  portalInvoice,
} from "@/server/portal/reads";
import { portalDownload, portalLogo } from "@/server/portal/downloads";
import { uploadPortalDocument } from "@/server/portal/uploads";
import {
  portalNotifications,
  readPortalNotice,
  updatePortalPreference,
} from "@/server/portal/notifications";
import { AccessError } from "@/server/access";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
import { objectInput } from "@/lib/client-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = {
  params: Promise<{ firmId: string; clientId: string; path?: string[] }>;
};
const json = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "private, no-store" } });
export async function GET(request: Request, { params }: Context) {
  try {
    const { firmId, clientId, path = [] } = await params,
      [section, id, action] = path;
    const context = await requireClientPortalAccess(
      request.headers,
      firmId,
      clientId,
    );
    const search = Object.fromEntries(new URL(request.url).searchParams);
    if (section === "files" && id && action === "download" && path.length === 3)
      return await portalDownload(request.headers, firmId, clientId, id);
    if (section === "logo" && path.length === 1)
      return await portalLogo(request.headers, firmId, clientId);
    if (!path.length) return json(await portalSummary(context));
    if (path.length === 1 && ["work", "requests", "billing"].includes(section))
      return json(await portalList(context, section, search));
    if (path.length === 1 && section === "documents")
      return json(await portalFiles(context, null, search));
    if (path.length === 1 && section === "notifications")
      return json(await portalNotifications(context, search.page));
    if (path.length === 2 && section === "requests")
      return json({
        request: await sharedRequest(context, id),
        files: await portalFiles(context, id, search),
      });
    if (path.length === 2 && section === "work")
      return json(await sharedWork(context, id));
    if (path.length === 2 && section === "billing")
      return json(await portalInvoice(context, id, search.page));
    throw unavailable();
  } catch (error) {
    return operationError(error);
  }
}
export async function POST(request: Request, { params }: Context) {
  try {
    const { firmId, clientId, path = [] } = await params,
      [section, id, action] = path;
    if (
      section === "requests" &&
      id &&
      action === "upload" &&
      path.length === 3
    )
      return json(await uploadPortalDocument(request, firmId, clientId, id));
    const body = await readMutationBody(request);
    if (section === "preferences" && path.length === 1) {
      const data = objectInput(body);
      if (typeof data.emailUpdates !== "boolean")
        throw new AccessError(
          400,
          "INVALID_PREFERENCE",
          "Choose whether to receive email updates.",
        );
      return json(
        await updatePortalPreference(
          request.headers,
          firmId,
          clientId,
          data.emailUpdates,
        ),
      );
    }
    if (
      section === "notifications" &&
      id &&
      action === "read" &&
      path.length === 3
    )
      return json(
        await readPortalNotice(request.headers, firmId, clientId, id),
      );
    throw unavailable();
  } catch (error) {
    return operationError(error);
  }
}
