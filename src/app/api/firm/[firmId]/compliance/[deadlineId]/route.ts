import { saveDeadline } from "@/server/compliance";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string; deadlineId: string }> },
) {
  try {
    const { firmId, deadlineId } = await params;
    return Response.json(
      await saveDeadline(
        request.headers,
        firmId,
        deadlineId,
        await readMutationBody(request, 16384),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
