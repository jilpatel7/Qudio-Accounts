import { saveWorkNotes } from "@/server/operations/work";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string; workId: string }> },
) {
  try {
    const { firmId, workId } = await params;
    return Response.json(
      {
        record: await saveWorkNotes(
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
