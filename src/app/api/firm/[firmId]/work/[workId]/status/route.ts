import { setWorkStatus } from "@/server/operations/work";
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
        record: await setWorkStatus(
          request.headers,
          firmId,
          workId,
          await readMutationBody(request),
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
