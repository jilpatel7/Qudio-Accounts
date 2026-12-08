import { retryDelivery } from "@/server/automation/notifications";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; jobId: string }> },
) {
  try {
    const { firmId, jobId } = await params;
    await readMutationBody(request);
    return Response.json(await retryDelivery(request.headers, firmId, jobId), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return operationError(e);
  }
}
