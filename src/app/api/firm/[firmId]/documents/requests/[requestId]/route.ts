import { updateRequest } from "@/server/operations/requests";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string; requestId: string }> },
) {
  try {
    const { firmId, requestId } = await params;
    return Response.json(
      {
        record: await updateRequest(
          request.headers,
          firmId,
          requestId,
          await readMutationBody(request, 16384),
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
