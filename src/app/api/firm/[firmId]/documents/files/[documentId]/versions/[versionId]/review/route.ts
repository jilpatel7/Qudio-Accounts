import { reviewDocumentVersion } from "@/server/operations/reviews";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ firmId: string; documentId: string; versionId: string }>;
  },
) {
  try {
    const { firmId, documentId, versionId } = await params;
    return Response.json(
      {
        version: await reviewDocumentVersion(
          request.headers,
          firmId,
          documentId,
          versionId,
          await readMutationBody(request),
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
