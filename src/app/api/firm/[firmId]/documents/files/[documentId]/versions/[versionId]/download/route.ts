import { downloadDocument } from "@/server/operations/downloads";
import { operationError } from "@/server/operations/response";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ firmId: string; documentId: string; versionId: string }>;
  },
) {
  try {
    const { firmId, documentId, versionId } = await params;
    return await downloadDocument(
      request.headers,
      firmId,
      documentId,
      versionId,
    );
  } catch (error) {
    return operationError(error);
  }
}
