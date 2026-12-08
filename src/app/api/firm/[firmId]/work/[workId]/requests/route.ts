import { createRequest } from "@/server/operations/requests";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; workId: string }> },
) {
  try {
    const { firmId, workId } = await params;
    return Response.json(
      {
        request: await createRequest(
          request.headers,
          firmId,
          workId,
          await readMutationBody(request, 16384),
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
