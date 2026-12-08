import { setRequestStatus } from "@/server/operations/requests";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; requestId: string }> },
) {
  try {
    const { firmId, requestId } = await params;
    return Response.json(
      {
        record: await setRequestStatus(
          request.headers,
          firmId,
          requestId,
          await readMutationBody(request),
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
